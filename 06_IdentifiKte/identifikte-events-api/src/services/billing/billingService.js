const db = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');
const MercadoPagoBillingAdapter = require('./mercadoPagoAdapter');
const { SUPPORTED_BILLING_CURRENCIES } = require('./currencies');

const ACTIVE_BILLING_PROVIDER = 'mercadopago';
const activeAdapter = new MercadoPagoBillingAdapter();
const CHECKOUT_STATE = Object.freeze({
  RESERVED: 'reserved',
  RECOVERING: 'recovering',
  PROVIDER_CREATED: 'provider_created',
  RECONCILIATION_REQUIRED: 'reconciliation_required',
  FAILED: 'failed',
});

const DEFAULT_CHECKOUT_RESERVATION_TTL_MS = 5 * 60 * 1000;
const configuredCheckoutReservationTtl = Number(process.env.CHECKOUT_RESERVATION_TTL_MS);
const CHECKOUT_RESERVATION_TTL_MS = Number.isFinite(configuredCheckoutReservationTtl)
  && configuredCheckoutReservationTtl > 0
  ? configuredCheckoutReservationTtl
  : DEFAULT_CHECKOUT_RESERVATION_TTL_MS;

const resolveBillingProvider = (provider) => {
  const requestedProvider = provider ? String(provider).trim().toLowerCase() : ACTIVE_BILLING_PROVIDER;
  if (requestedProvider !== ACTIVE_BILLING_PROVIDER) {
    throw new AppError(`El proveedor ${requestedProvider} no está activo para billing`, 400, 'PROVIDER_NOT_ACTIVE');
  }
  return ACTIVE_BILLING_PROVIDER;
};

const getOrganizationPayerEmail = async (organizationId, client = db) => {
  const result = await client.query(
    `
      SELECT COALESCE(
        NULLIF(TRIM(bd.billing_email), ''),
        NULLIF(TRIM(owner_user.email), '')
      ) AS payer_email
      FROM organizations o
      LEFT JOIN billing_details bd ON bd.organization_id = o.id
      LEFT JOIN LATERAL (
        SELECT email
        FROM users
        WHERE organization_id = o.id
          AND role = 'owner'
          AND status = 'active'
        ORDER BY created_at ASC
        LIMIT 1
      ) owner_user ON TRUE
      WHERE o.id = $1
    `,
    [organizationId]
  );
  return result.rows[0]?.payer_email || null;
};

/** Creates an invoice in the system. */
const generateInvoice = async ({ organizationId, subscriptionId, amount, currency, description, periodStart, periodEnd, status = 'draft', client = db }) => {
  const invoiceCurrency = String(currency || '').trim().toUpperCase();
  if (!SUPPORTED_BILLING_CURRENCIES.includes(invoiceCurrency)) throw new AppError('La moneda de la factura es obligatoria y debe estar soportada', 400, 'INVOICE_CURRENCY_REQUIRED');
  const result = await client.query(
    `
      INSERT INTO invoices (
        organization_id, subscription_id, amount, currency, status,
        description, billing_period_start, billing_period_end
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `,
    [organizationId, subscriptionId, amount, invoiceCurrency, status, description, periodStart, periodEnd]
  );
  return result.rows[0];
};

const checkoutAttemptIdFor = (invoiceId) => `saas-checkout:${invoiceId}`;
const paymentMetadata = (payment) => payment?.metadata || {};
const checkoutReservationTimestamp = (payment) => {
  const metadata = paymentMetadata(payment);
  const candidate = metadata.recovery_started_at || metadata.reserved_at || payment?.updated_at || payment?.created_at;
  const timestamp = candidate ? new Date(candidate).getTime() : NaN;
  return Number.isFinite(timestamp) ? timestamp : Date.now();
};
const isCheckoutReservationStale = (payment, now = Date.now()) => (
  now - checkoutReservationTimestamp(payment) >= CHECKOUT_RESERVATION_TTL_MS
);

const checkoutResponse = (payment, status = 'checkout_created') => ({
  payment,
  status,
  pending: true,
  checkoutUrl: paymentMetadata(payment).checkout_url || null,
  preferenceId: paymentMetadata(payment).preference_id || null,
  requiresReconciliation: paymentMetadata(payment).checkout_state === CHECKOUT_STATE.RECONCILIATION_REQUIRED,
});

/**
 * TX #1: lock the invoice, validate the attempt and persist a durable
 * checkout reservation. No provider/network call is made in this callback.
 */
const reserveCheckout = async ({ organizationId, invoiceId, provider, adapter = activeAdapter }) => {
  const resolvedProvider = resolveBillingProvider(provider);
  if (typeof adapter.createCheckout !== 'function') {
    throw new AppError(`El proveedor ${provider} no soporta checkout de invoices`, 501, 'CHECKOUT_NOT_SUPPORTED');
  }

  return db.withTenantTransaction(organizationId, async (client) => {
    const invoiceResult = await client.query(
      `SELECT * FROM invoices WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [invoiceId, organizationId]
    );
    if (invoiceResult.rows.length === 0) throw new AppError('Factura no encontrada', 404);

    const invoice = invoiceResult.rows[0];
    if (invoice.status === 'paid') {
      throw new AppError('La factura ya se encuentra pagada', 400);
    }
    if (!invoice.currency) {
      throw new AppError('No se puede iniciar el pago: la moneda histórica de esta factura no está registrada.', 409, 'INVOICE_CURRENCY_REQUIRED');
    }

    const attemptId = checkoutAttemptIdFor(invoice.id);
    const existingResult = await client.query(
      `
        SELECT * FROM payments
        WHERE invoice_id = $1
          AND (
            (status IN ('pending', 'paid') AND metadata->>'preference_id' IS NOT NULL)
            OR metadata->>'checkout_attempt_id' = $2
          )
        ORDER BY created_at DESC
        LIMIT 1
        FOR UPDATE
      `,
      [invoice.id, attemptId]
    );

    if (existingResult.rows.length > 0) {
      const payment = existingResult.rows[0];
      const metadata = paymentMetadata(payment);

      if (metadata.preference_id) return { kind: 'ready', response: checkoutResponse(payment) };
      if (metadata.checkout_state === CHECKOUT_STATE.RECONCILIATION_REQUIRED) {
        return {
          kind: 'reconciliation_required',
          response: checkoutResponse(payment, 'checkout_reconciliation_required'),
        };
      }
      if ([CHECKOUT_STATE.RESERVED, CHECKOUT_STATE.PROVIDER_CREATED, CHECKOUT_STATE.RECOVERING].includes(metadata.checkout_state)) {
        if (!isCheckoutReservationStale(payment)) {
          return { kind: 'in_progress', response: checkoutResponse(payment, 'checkout_pending') };
        }

        const recoveryResult = await client.query(
          `
            UPDATE payments
            SET metadata = (COALESCE(metadata, '{}'::jsonb) - 'error_code' - 'error_message') || $2::jsonb,
                updated_at = NOW()
            WHERE id = $1
              AND organization_id = $3
              AND metadata->>'checkout_attempt_id' = $4
              AND metadata->>'checkout_state' IN ('reserved', 'recovering', 'provider_created')
            RETURNING *
          `,
          [
            payment.id,
            JSON.stringify({
              checkout_state: CHECKOUT_STATE.RECOVERING,
              recovery_started_at: new Date().toISOString(),
            }),
            organizationId,
            attemptId,
          ]
        );

        if (recoveryResult.rows.length === 0) {
          return { kind: 'in_progress', response: checkoutResponse(payment, 'checkout_pending') };
        }

        return {
          kind: 'recover',
          invoice,
          payment: recoveryResult.rows[0],
          attemptId,
          payerEmail: invoice.payer_email || await getOrganizationPayerEmail(invoice.organization_id, client),
        };
      }

      // Only a definitive provider rejection can be retried. Ambiguous
      // outcomes remain reconciliation_required and never enter this branch.
      if (metadata.checkout_state === CHECKOUT_STATE.FAILED) {
        const resetResult = await client.query(
          `
            UPDATE payments
            SET status = 'pending',
                metadata = (COALESCE(metadata, '{}'::jsonb) - 'error_code' - 'error_message') || $2::jsonb,
                updated_at = NOW()
            WHERE id = $1
            RETURNING *
          `,
          [payment.id, JSON.stringify({ checkout_state: CHECKOUT_STATE.RESERVED })]
        );
        return {
          kind: 'create',
          invoice,
          payment: resetResult.rows[0],
          attemptId,
          payerEmail: invoice.payer_email || await getOrganizationPayerEmail(invoice.organization_id, client),
        };
      }
    }

    const paymentResult = await client.query(
      `
        INSERT INTO payments (
          organization_id, invoice_id, amount, currency, provider,
          provider_payment_id, status, metadata
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING *
      `,
      [
        invoice.organization_id,
        invoice.id,
        invoice.amount,
        invoice.currency,
        resolvedProvider,
        null,
        'pending',
        {
          checkout_attempt_id: attemptId,
          checkout_state: CHECKOUT_STATE.RESERVED,
          reserved_at: new Date().toISOString(),
          external_reference: invoice.id,
          invoice_id: invoice.id,
          organization_id: invoice.organization_id,
          is_saas_billing: true,
        },
      ]
    );

    return {
      kind: 'create',
      invoice,
      payment: paymentResult.rows[0],
      attemptId,
      payerEmail: invoice.payer_email || await getOrganizationPayerEmail(invoice.organization_id, client),
    };
  });
};

/** TX #2: persist the provider result without repeating the external call. */
const finalizeCheckout = async ({ organizationId, reservation, checkoutResult }) => (
  db.withTenantTransaction(organizationId, async (client) => {
    const paymentResult = await client.query(
      `SELECT * FROM payments WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [reservation.payment.id, organizationId]
    );
    if (paymentResult.rows.length === 0) {
      throw new AppError('No se encontro el intento de checkout SaaS', 409, 'CHECKOUT_ATTEMPT_NOT_FOUND');
    }

    const payment = paymentResult.rows[0];
    const mergedMetadata = {
      ...paymentMetadata(payment),
      checkout_state: CHECKOUT_STATE.PROVIDER_CREATED,
      preference_id: checkoutResult.preferenceId,
      checkout_url: checkoutResult.checkoutUrl,
    };
    const updatedPaymentResult = await client.query(
      `
        UPDATE payments
        SET metadata = $2::jsonb, updated_at = NOW()
        WHERE id = $1
        RETURNING *
      `,
      [payment.id, JSON.stringify(mergedMetadata)]
    );

    // A webhook may have confirmed the payment while the provider call was
    // in flight. Never downgrade a confirmed payment or invoice.
    if (!['paid', 'success'].includes(payment.status)) {
      await client.query(
        `UPDATE invoices SET status = 'checkout_created', invoice_url = $2, updated_at = NOW() WHERE id = $1 AND status <> 'paid'`,
        [reservation.invoice.id, checkoutResult.checkoutUrl]
      );
    }
    return checkoutResponse(updatedPaymentResult.rows[0]);
  })
);

const markCheckoutState = async ({ organizationId, reservation, state, error }) => {
  const errorCode = error?.code ? String(error.code).slice(0, 80) : null;
  const errorMessage = error?.message ? String(error.message).slice(0, 500) : null;
  return db.withTenantTransaction(organizationId, async (client) => {
    const result = await client.query(
      `
        UPDATE payments
        SET status = CASE WHEN $2 = 'failed' THEN 'failed' ELSE status END,
            metadata = COALESCE(metadata, '{}'::jsonb) || $3::jsonb,
            updated_at = NOW()
        WHERE id = $1 AND organization_id = $4
        RETURNING *
      `,
      [
        reservation.payment.id,
        state,
        JSON.stringify({ checkout_state: state, error_code: errorCode, error_message: errorMessage }),
        organizationId,
      ]
    );
    return result.rows[0] || null;
  });
};

const isDefinitiveCheckoutError = (error) => [
  'PAYER_EMAIL_REQUIRED',
  'CHECKOUT_NOT_SUPPORTED',
  'PROVIDER_NOT_ACTIVE',
  'MP_PREFERENCE_ERROR',
].includes(error?.code);

const providerCheckoutContext = (reservation) => ({
  organization_id: reservation.invoice.organization_id,
  invoiceId: reservation.invoice.id,
  checkoutAttemptId: reservation.attemptId,
  externalReference: reservation.invoice.id,
  description: reservation.invoice.description,
  payerEmail: reservation.payerEmail,
});

const markReconciliationRequired = async ({ organizationId, reservation, error }) => {
  const payment = await markCheckoutState({
    organizationId,
    reservation,
    state: CHECKOUT_STATE.RECONCILIATION_REQUIRED,
    error,
  });
  return checkoutResponse(payment, 'checkout_reconciliation_required');
};

const recoverOrCreateCheckout = async ({ organizationId, reservation, adapter }) => {
  if (typeof adapter.findCheckoutByExternalReference !== 'function') {
    return markReconciliationRequired({
      organizationId,
      reservation,
      error: Object.assign(new Error('El proveedor no permite reconciliar el checkout por referencia'), {
        code: 'CHECKOUT_LOOKUP_UNSUPPORTED',
      }),
    });
  }

  let providerCheckout;
  try {
    providerCheckout = await adapter.findCheckoutByExternalReference(
      reservation.invoice.id,
      reservation.attemptId
    );
  } catch (error) {
    return markReconciliationRequired({ organizationId, reservation, error });
  }

  if (providerCheckout?.ambiguous) {
    return markReconciliationRequired({
      organizationId,
      reservation,
      error: Object.assign(new Error('No se pudo determinar el checkout existente en el proveedor'), {
        code: 'CHECKOUT_LOOKUP_AMBIGUOUS',
      }),
    });
  }

  if (providerCheckout) {
    try {
      return await finalizeCheckout({
        organizationId,
        reservation,
        checkoutResult: providerCheckout,
      });
    } catch (error) {
      return markReconciliationRequired({ organizationId, reservation, error });
    }
  }

  // A paid payment may have been confirmed by the billing webhook while the
  // original checkout request was unavailable. Never create another
  // preference in that state merely because its provider reference is absent.
  if (['paid', 'success'].includes(reservation.payment.status)) {
    return markReconciliationRequired({
      organizationId,
      reservation,
      error: Object.assign(new Error('El pago SaaS fue confirmado sin referencia local del checkout'), {
        code: 'CHECKOUT_PROVIDER_REFERENCE_MISSING',
      }),
    });
  }

  try {
    const checkoutResult = await adapter.createCheckout(
      reservation.invoice,
      providerCheckoutContext(reservation)
    );
    return await finalizeCheckout({ organizationId, reservation, checkoutResult });
  } catch (error) {
    const state = isDefinitiveCheckoutError(error)
      ? CHECKOUT_STATE.FAILED
      : CHECKOUT_STATE.RECONCILIATION_REQUIRED;
    if (state === CHECKOUT_STATE.RECONCILIATION_REQUIRED) {
      return markReconciliationRequired({ organizationId, reservation, error });
    }
    await markCheckoutState({ organizationId, reservation, state, error });
    throw error;
  }
};

/**
 * SaaS checkout orchestration. Database transactions are deliberately short:
 * reserve -> provider call outside PostgreSQL -> finalize/reconcile.
 */
const processPayment = async ({ organizationId, invoiceId, provider, adapter = activeAdapter }) => {
  const reservation = await reserveCheckout({ organizationId, invoiceId, provider, adapter });
  if (reservation.kind === 'recover') {
    return recoverOrCreateCheckout({ organizationId, reservation, adapter });
  }
  if (reservation.kind !== 'create') return reservation.response;

  let checkoutResult;
  try {
    checkoutResult = await adapter.createCheckout(reservation.invoice, providerCheckoutContext(reservation));
  } catch (error) {
    const state = isDefinitiveCheckoutError(error)
      ? CHECKOUT_STATE.FAILED
      : CHECKOUT_STATE.RECONCILIATION_REQUIRED;
    await markCheckoutState({ organizationId, reservation, state, error });
    if (state === CHECKOUT_STATE.RECONCILIATION_REQUIRED) {
      const payment = await db.withTenantTransaction(organizationId, async (client) => {
        const result = await client.query('SELECT * FROM payments WHERE id = $1', [reservation.payment.id]);
        return result.rows[0];
      });
      return checkoutResponse(payment, 'checkout_reconciliation_required');
    }
    throw error;
  }

  try {
    return await finalizeCheckout({ organizationId, reservation, checkoutResult });
  } catch (error) {
    // Provider success is external and durable; preserve a local state that
    // prevents a retry from blindly creating a second preference.
    await markCheckoutState({
      organizationId,
      reservation,
      state: CHECKOUT_STATE.RECONCILIATION_REQUIRED,
      error,
    });
    throw error;
  }
};

const getInvoices = async (organizationId) => {
  const result = await db.query(
    `SELECT * FROM invoices WHERE organization_id = $1 ORDER BY created_at DESC`,
    [organizationId]
  );
  return result.rows.map((invoice) => ({ ...invoice, currencyUnavailable: !invoice.currency }));
};

const getPayments = async (organizationId) => {
  const result = await db.query(
    `SELECT * FROM payments WHERE organization_id = $1 ORDER BY created_at DESC`,
    [organizationId]
  );
  return result.rows;
};

module.exports = {
  generateInvoice,
  getOrganizationPayerEmail,
  processPayment,
  getInvoices,
  getPayments,
  ACTIVE_BILLING_PROVIDER,
  CHECKOUT_STATE,
  CHECKOUT_RESERVATION_TTL_MS,
  isCheckoutReservationStale,
  resolveBillingProvider,
};
