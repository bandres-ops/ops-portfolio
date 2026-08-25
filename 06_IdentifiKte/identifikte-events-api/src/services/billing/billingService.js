const db = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');
const MercadoPagoBillingAdapter = require('./mercadoPagoAdapter');

const ACTIVE_BILLING_PROVIDER = 'mercadopago';
const activeAdapter = new MercadoPagoBillingAdapter();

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

/**
 * Creates an invoice in the system.
 */
const generateInvoice = async ({ organizationId, subscriptionId, amount, description, periodStart, periodEnd, status = 'draft', client = db }) => {
  const result = await client.query(
    `
      INSERT INTO invoices (
        organization_id, subscription_id, amount, status, 
        description, billing_period_start, billing_period_end
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `,
    [organizationId, subscriptionId, amount, status, description, periodStart, periodEnd]
  );
  return result.rows[0];
};

/**
 * Process payment for an invoice using the specified gateway.
 */
const processPayment = async ({ organizationId, invoiceId, provider }) => {
  const client = await db.pool.connect();
  
  try {
    await client.query('BEGIN');

    // 1. Get the invoice
    const invoiceResult = await client.query(
      `SELECT * FROM invoices WHERE id = $1 AND organization_id = $2 FOR UPDATE`,
      [invoiceId, organizationId]
    );

    if (invoiceResult.rows.length === 0) {
      throw new AppError('Factura no encontrada', 404);
    }

    const invoice = invoiceResult.rows[0];

    if (invoice.status === 'paid') {
      throw new AppError('La factura ya se encuentra pagada', 400);
    }

    const existingCheckout = await client.query(
      `
        SELECT * FROM payments
        WHERE invoice_id = $1
          AND status = 'pending'
          AND metadata->>'preference_id' IS NOT NULL
        ORDER BY created_at DESC
        LIMIT 1
      `,
      [invoice.id]
    );

    if (existingCheckout.rows.length > 0) {
      const payment = existingCheckout.rows[0];
      await client.query('COMMIT');
      return {
        status: 'checkout_created',
        pending: true,
        checkoutUrl: payment.metadata?.checkout_url || null,
        preferenceId: payment.metadata?.preference_id || null,
        payment,
      };
    }

    // Mercado Pago es el único provider productivo. Stripe permanece fuera del
    // runtime activo hasta que exista una implementación y validación completa.
    resolveBillingProvider(provider);
    const adapter = activeAdapter;

    // 3. Create a hosted checkout. Payment confirmation is webhook-driven.
    if (typeof adapter.createCheckout !== 'function') {
      throw new AppError(`El proveedor ${provider} no soporta checkout de invoices`, 501, 'CHECKOUT_NOT_SUPPORTED');
    }
    const checkoutResult = await adapter.createCheckout(invoice, {
      organization_id: invoice.organization_id,
      invoiceId: invoice.id,
      description: invoice.description,
      payerEmail: invoice.payer_email || await getOrganizationPayerEmail(invoice.organization_id, client),
    });

    // 4. Record the Payment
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
        'ARS',
        provider,
        null,
        'pending',
        {
          preference_id: checkoutResult.preferenceId,
          checkout_url: checkoutResult.checkoutUrl,
          invoice_id: invoice.id,
          organization_id: invoice.organization_id,
          is_saas_billing: true,
        },
      ]
    );

    // 5. The invoice remains unpaid until the SaaS webhook confirms it.
    await client.query(
      `UPDATE invoices SET status = 'checkout_created', invoice_url = $2, updated_at = NOW() WHERE id = $1`,
      [invoice.id, checkoutResult.checkoutUrl]
    );

    await client.query('COMMIT');
    
    return {
      payment: paymentResult.rows[0],
      status: 'checkout_created',
      pending: true,
      checkoutUrl: checkoutResult.checkoutUrl,
      preferenceId: checkoutResult.preferenceId,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

const getInvoices = async (organizationId) => {
  const result = await db.query(
    `SELECT * FROM invoices WHERE organization_id = $1 ORDER BY created_at DESC`,
    [organizationId]
  );
  return result.rows;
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
  resolveBillingProvider,
};
