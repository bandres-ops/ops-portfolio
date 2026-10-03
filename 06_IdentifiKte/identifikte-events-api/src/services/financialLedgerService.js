const crypto = require('node:crypto');
const db = require('../config/database');

const LEDGER_ENTRY_TYPES = Object.freeze({
  CHECKOUT_CREATED: 'checkout_created',
  PAYMENT_APPROVED: 'payment_approved',
  PLATFORM_FEE_RECORDED: 'platform_fee',
  PLATFORM_FEE: 'platform_fee',
  MANUAL_PAYMENT: 'manual_payment_approval',
  REFUND: 'refund',
  CHARGEBACK: 'chargeback',
  CANCELLATION: 'cancellation',
  MANUAL_PAYMENT_APPROVAL: 'manual_payment_approval',
  RECONCILIATION_ADJUSTMENT: 'reconciliation_adjustment',
});

const normalizeAmount = (value) => {
  if (value === null || value === undefined || value === '') return 0;
  const amount = Number(value);
  if (!Number.isFinite(amount)) throw new Error('Ledger amount must be finite');
  return Math.round((amount + Number.EPSILON) * 100) / 100;
};

const normalizeOptionalAmount = (value) => (
  value === null || value === undefined || value === '' ? null : normalizeAmount(value)
);

const safeMetadata = (metadata) => {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return {};
  const forbidden = /token|secret|password|authorization|card|cvv|security.?code/i;
  const sanitize = (value, depth = 0) => {
    if (depth > 3 || value === null || typeof value === 'number' || typeof value === 'boolean') return value;
    if (typeof value === 'string') return value.slice(0, 500);
    if (Array.isArray(value)) return value.slice(0, 20).map((item) => sanitize(item, depth + 1));
    if (typeof value !== 'object') return undefined;
    return Object.fromEntries(Object.entries(value).slice(0, 50).flatMap(([key, item]) => {
      if (forbidden.test(key)) return [];
      const sanitized = sanitize(item, depth + 1);
      return sanitized === undefined ? [] : [[key.slice(0, 100), sanitized]];
    }));
  };
  return sanitize(metadata) || {};
};

const extractProcessorFee = (payment) => {
  if (!Array.isArray(payment?.fee_details)) return null;
  const fees = payment.fee_details
    .filter((fee) => fee?.type === 'mercadopago_fee')
    .map((fee) => Number(fee.amount))
    .filter(Number.isFinite);
  return fees.length ? normalizeAmount(fees.reduce((sum, fee) => sum + fee, 0)) : null;
};

const reconcileProviderSnapshot = ({ registration, payment }) => {
  const expectedAmount = normalizeAmount(registration.buyer_total ?? registration.ticket_price ?? 0);
  const providerAmount = normalizeAmount(payment?.transaction_amount ?? payment?.total_amount ?? 0);
  const expectedCurrency = String(registration.currency || 'ARS').toUpperCase();
  const providerCurrency = payment?.currency_id ? String(payment.currency_id).toUpperCase() : null;
  const mismatches = [];

  if (expectedAmount !== providerAmount) mismatches.push('amount');
  if (providerCurrency && providerCurrency !== expectedCurrency) mismatches.push('currency');
  if (payment?.metadata?.event_id && payment.metadata.event_id !== registration.event_id) {
    mismatches.push('event_id');
  }

  return {
    matched: mismatches.length === 0,
    mismatches,
    expectedAmount,
    providerAmount,
    expectedCurrency,
    providerCurrency,
    processorFee: extractProcessorFee(payment),
  };
};

const stableKey = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

const appendLedgerEntry = async ({
  client = db,
  organizationId,
  eventId = null,
  registrationId = null,
  orderId = null,
  provider,
  providerEventId = null,
  providerPaymentId = null,
  currency,
  amount,
  baseAmount = null,
  buyerTotal = null,
  platformFee = 0,
  processorFee = null,
  entryType,
  status = 'observed',
  occurredAt = new Date(),
  idempotencyKey,
  metadata = {},
}) => {
  if (!organizationId || !provider || !currency || !entryType || !idempotencyKey) {
    throw new Error('Financial ledger identity is incomplete');
  }

  const result = await client.query(
    `INSERT INTO financial_ledger_entries (
       organization_id, event_id, registration_id, order_id,
       provider, provider_event_id, provider_payment_id,
       currency, amount, base_amount, buyer_total, platform_fee, processor_fee,
       entry_type, status, occurred_at, idempotency_key, metadata
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18::jsonb)
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING *`,
    [
      organizationId,
      eventId,
      registrationId,
      orderId,
      String(provider),
      providerEventId === null ? null : String(providerEventId),
      providerPaymentId === null ? null : String(providerPaymentId),
      String(currency).toUpperCase(),
      normalizeAmount(amount),
      normalizeOptionalAmount(baseAmount),
      normalizeOptionalAmount(buyerTotal),
      normalizeAmount(platformFee),
      normalizeOptionalAmount(processorFee),
      entryType,
      status,
      new Date(occurredAt),
      String(idempotencyKey),
      JSON.stringify(safeMetadata(metadata)),
    ]
  );

  if (result.rows[0]) return { created: true, entry: result.rows[0] };

  const existing = await client.query(
    'SELECT * FROM financial_ledger_entries WHERE idempotency_key = $1',
    [String(idempotencyKey)]
  );
  return { created: false, entry: existing.rows[0] || null };
};

const recordCheckoutCreated = ({ registration, event, provider, client = db }) => appendLedgerEntry({
  client,
  organizationId: registration.organization_id || event.organization_id,
  eventId: registration.event_id || event.id,
  registrationId: registration.id,
  provider,
  currency: registration.currency || 'ARS',
  amount: registration.buyer_total ?? registration.ticket_price ?? 0,
  baseAmount: registration.base_amount ?? registration.ticket_price ?? 0,
  buyerTotal: registration.buyer_total ?? registration.ticket_price ?? 0,
  platformFee: registration.identifikte_fee_amount || 0,
  entryType: LEDGER_ENTRY_TYPES.CHECKOUT_CREATED,
  idempotencyKey: `checkout:${registration.id}`,
  metadata: { payment_status: registration.payment_status || 'pending' },
});

const recordProviderPaymentEvent = async ({
  registration,
  event,
  payment,
  providerEventId,
  providerPaymentId,
  resolvedStatus,
  processorFee,
  client = db,
}) => {
  const amount = registration.buyer_total ?? registration.ticket_price ?? 0;
  const baseAmount = registration.base_amount ?? registration.ticket_price ?? amount;
  const buyerTotal = registration.buyer_total ?? amount;
  const platformFee = registration.identifikte_fee_amount || 0;
  const common = {
    client,
    organizationId: registration.organization_id || event.organization_id,
    eventId: registration.event_id || event.id,
    registrationId: registration.id,
    provider: 'mercadopago',
    providerEventId,
    providerPaymentId,
    currency: registration.currency || payment.currency_id || 'ARS',
    baseAmount,
    buyerTotal,
    processorFee,
    occurredAt: payment.date_approved || payment.date_created || new Date(),
    metadata: {
      provider_status: payment.status || resolvedStatus,
      source: 'provider_snapshot',
    },
  };

  const entries = [];
  if (resolvedStatus === 'paid') {
    entries.push(await appendLedgerEntry({
      ...common,
      amount,
      baseAmount,
      buyerTotal,
      platformFee,
      entryType: LEDGER_ENTRY_TYPES.PAYMENT_APPROVED,
      idempotencyKey: `mercadopago:${providerPaymentId}:payment_approved`,
    }));
    if (platformFee !== 0) {
      entries.push(await appendLedgerEntry({
        ...common,
        amount: platformFee,
        baseAmount,
        buyerTotal,
        platformFee,
        entryType: LEDGER_ENTRY_TYPES.PLATFORM_FEE,
        idempotencyKey: `mercadopago:${providerPaymentId}:platform_fee`,
      }));
    }
  } else if (['refunded', 'charged_back', 'cancelled'].includes(resolvedStatus)) {
    const entryType = resolvedStatus === 'refunded'
      ? LEDGER_ENTRY_TYPES.REFUND
      : resolvedStatus === 'charged_back'
        ? LEDGER_ENTRY_TYPES.CHARGEBACK
        : LEDGER_ENTRY_TYPES.CANCELLATION;
    entries.push(await appendLedgerEntry({
      ...common,
      amount: -Math.abs(normalizeAmount(amount)),
      baseAmount: -Math.abs(normalizeAmount(baseAmount)),
      buyerTotal: -Math.abs(normalizeAmount(buyerTotal)),
      platformFee: -Math.abs(normalizeAmount(platformFee)),
      entryType,
      idempotencyKey: `mercadopago:${providerPaymentId}:${entryType}`,
    }));
  }
  return entries;
};

const recordManualPaymentApproval = ({ registration, event, actorId, client = db }) => appendLedgerEntry({
  client,
  organizationId: registration.organization_id || event.organization_id,
  eventId: registration.event_id || event.id,
  registrationId: registration.id,
  provider: 'manual',
  currency: registration.currency || 'ARS',
  amount: registration.buyer_total ?? registration.ticket_price ?? 0,
  baseAmount: registration.base_amount ?? registration.ticket_price ?? 0,
  buyerTotal: registration.buyer_total ?? registration.ticket_price ?? 0,
  platformFee: registration.identifikte_fee_amount || 0,
  entryType: LEDGER_ENTRY_TYPES.MANUAL_PAYMENT_APPROVAL,
  idempotencyKey: `manual:${registration.id}:payment_approved`,
  metadata: {
    actor_id: actorId || null,
    registration_source: registration.registration_source || null,
    payment_method: registration.payment_method || null,
    reason: registration.manual_reason || null,
  },
});

const recordCancellation = ({ registration, event, client = db }) => appendLedgerEntry({
  client,
  organizationId: registration.organization_id || event.organization_id,
  eventId: registration.event_id || event.id,
  registrationId: registration.id,
  provider: registration.payment_provider || 'internal',
  providerPaymentId: registration.provider_payment_id || registration.payment_id || null,
  currency: registration.currency || 'ARS',
  amount: -Math.abs(normalizeAmount(registration.buyer_total ?? registration.ticket_price ?? 0)),
  baseAmount: -Math.abs(normalizeAmount(registration.base_amount ?? registration.ticket_price ?? 0)),
  buyerTotal: -Math.abs(normalizeAmount(registration.buyer_total ?? registration.ticket_price ?? 0)),
  platformFee: -Math.abs(normalizeAmount(registration.identifikte_fee_amount || 0)),
  entryType: LEDGER_ENTRY_TYPES.CANCELLATION,
  idempotencyKey: `cancellation:${registration.id}`,
});

const recordReconciliationAdjustment = ({
  organizationId,
  eventId = null,
  registrationId = null,
  orderId = null,
  provider,
  providerEventId = null,
  providerPaymentId,
  currency,
  amount,
  baseAmount = null,
  buyerTotal = null,
  reason,
  idempotencyKey,
  client = db,
}) => appendLedgerEntry({
  client,
  organizationId,
  eventId,
  registrationId,
  orderId,
  provider,
  providerEventId,
  providerPaymentId,
  currency,
  amount,
  baseAmount,
  buyerTotal,
  entryType: LEDGER_ENTRY_TYPES.RECONCILIATION_ADJUSTMENT,
  idempotencyKey,
  metadata: { reason: String(reason || 'manual reconciliation').slice(0, 500) },
});

/**
 * Read-only reconciliation. It compares the provider snapshot with the
 * append-only ticketing ledger and never changes payments, registrations or
 * ledger history.
 */
const reconcileLedgerAgainstProvider = async ({
  organizationId,
  provider = 'mercadopago',
  providerPaymentId,
  providerAmount,
  providerCurrency,
  client = db,
}) => {
  if (!organizationId || !providerPaymentId) throw new Error('Reconciliation identity is incomplete');
  const result = await client.query(
    `WITH per_currency AS (
       SELECT currency,
         SUM(amount) FILTER (WHERE entry_type IN ('payment_approved', 'refund', 'chargeback', 'cancellation')) AS amount,
         SUM(platform_fee) FILTER (WHERE entry_type IN ('payment_approved', 'refund', 'chargeback', 'cancellation')) AS platform_fee,
         COUNT(*)::int AS entry_count
       FROM financial_ledger_entries
       WHERE organization_id = $1 AND provider = $2 AND provider_payment_id = $3
       GROUP BY currency
     )
     SELECT CASE WHEN COUNT(*) > 1 THEN NULL ELSE COALESCE(MAX(amount), 0) END AS internal_amount,
       CASE WHEN COUNT(*) > 1 THEN NULL ELSE COALESCE(MAX(platform_fee), 0) END AS internal_platform_fee,
       CASE WHEN COUNT(*) > 1 THEN NULL ELSE MAX(currency) END AS internal_currency,
       COUNT(*) > 1 AS internal_mixed_currencies,
       COALESCE(jsonb_agg(jsonb_build_object('currency', currency, 'amount', COALESCE(amount, 0), 'platform_fee', COALESCE(platform_fee, 0)) ORDER BY currency), '[]'::jsonb) AS internal_amounts_by_currency,
       COALESCE(SUM(entry_count), 0)::int AS entry_count
     FROM per_currency`,
    [organizationId, provider, String(providerPaymentId)]
  );
  const row = result.rows[0] || {};
  const internalMixedCurrencies = Boolean(row.internal_mixed_currencies);
  const internalAmount = internalMixedCurrencies ? null : normalizeAmount(row.internal_amount);
  const externalAmount = normalizeAmount(providerAmount);
  const internalCurrency = !internalMixedCurrencies && row.internal_currency ? String(row.internal_currency).toUpperCase() : null;
  const externalCurrency = providerCurrency ? String(providerCurrency).toUpperCase() : null;
  const mismatches = [];
  if (internalMixedCurrencies) mismatches.push('currency');
  else if (internalAmount !== externalAmount) mismatches.push('amount');
  if (externalCurrency && internalCurrency && externalCurrency !== internalCurrency) mismatches.push('currency');
  return {
    matched: mismatches.length === 0,
    mismatches,
    provider: { amount: externalAmount, currency: externalCurrency, paymentId: String(providerPaymentId) },
    identifikte: {
      amount: internalAmount,
      currency: internalCurrency,
      mixedCurrencies: internalMixedCurrencies,
      amountsByCurrency: row.internal_amounts_by_currency || [],
      platformFee: internalMixedCurrencies ? null : normalizeAmount(row.internal_platform_fee),
      entryCount: Number(row.entry_count || 0),
    },
  };
};

module.exports = {
  LEDGER_ENTRY_TYPES,
  normalizeAmount,
  stableKey,
  reconcileProviderSnapshot,
  appendLedgerEntry,
  recordCheckoutCreated,
  recordProviderPaymentEvent,
  recordManualPaymentApproval,
  recordCancellation,
  recordReconciliationAdjustment,
  reconcileLedgerAgainstProvider,
};
