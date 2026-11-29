const { AppError } = require('../middleware/errorHandler');
const { resolveTerms } = require('../services/billing/subscriptionContract');

const findPayment = async (client, id) => {
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`saas-payment:${id}`]);
  const result = await client.query("SELECT * FROM payments WHERE provider_payment_id=$1 AND provider='mercadopago' FOR UPDATE", [id]);
  return result.rows[0] || null;
};

const findInvoice = async (client, id) => (await client.query('SELECT * FROM invoices WHERE id=$1 FOR UPDATE', [id])).rows[0];

const recurringInvoice = async (client, payment, existing) => {
  const subscriptionId = payment.external_reference;
  if (!subscriptionId) return null;
  const result = await client.query(`SELECT s.*, p.interval_count, p.interval_type
    FROM subscriptions s JOIN plans p ON p.id=s.plan_id WHERE s.id=$1 FOR UPDATE OF s`, [subscriptionId]);
  const subscription = result.rows[0];
  if (!subscription) return null;
  if (subscription.contract_terms) {
    subscription.interval_count = Number(subscription.contract_terms.interval_count);
    subscription.interval_type = subscription.contract_terms.interval_type;
  }
  if (existing) {
    const invoice = await findInvoice(client, existing.invoice_id);
    if (invoice?.subscription_id !== subscription.id) throw new AppError('La suscripción del pago no coincide.', 409, 'SAAS_PAYMENT_REFERENCE_MISMATCH');
    return { invoice, subscription };
  }
  const terms = await resolveTerms(subscription);
  subscription.interval_count = Number(terms.interval_count);
  subscription.interval_type = terms.interval_type;
  await client.query('UPDATE subscriptions SET contract_terms=$1::jsonb WHERE id=$2 AND contract_terms IS NULL',
    [JSON.stringify(terms), subscription.id]);
  const inserted = await client.query(`INSERT INTO invoices
    (organization_id,subscription_id,amount,currency,status,description)
    VALUES($1,$2,$3,$4,'draft','Renovación de Suscripción') RETURNING *`,
  [subscription.organization_id, subscription.id, terms.amount, terms.currency]);
  return { invoice: inserted.rows[0], subscription };
};

const storePayment = async (client, { invoice, payment, existing, status, metadata }) => {
  let row = existing;
  if (!row) {
    const pending = await client.query(`SELECT id FROM payments WHERE invoice_id=$1
      AND organization_id=$2 AND provider='mercadopago' AND status='pending' AND provider_payment_id IS NULL
      ORDER BY created_at DESC LIMIT 1 FOR UPDATE`, [invoice.id, invoice.organization_id]);
    row = pending.rows[0];
  }
  const values = [payment.transaction_amount, invoice.currency, String(payment.id), status, JSON.stringify(metadata)];
  if (row) {
    await client.query(`UPDATE payments SET amount=$1,currency=$2,provider_payment_id=$3,status=$4,
      metadata=COALESCE(metadata,'{}'::jsonb)||$5::jsonb,updated_at=NOW()
      WHERE id=$6 AND invoice_id=$7 AND organization_id=$8`, [...values, row.id, invoice.id, invoice.organization_id]);
  } else {
    await client.query(`INSERT INTO payments(amount,currency,provider_payment_id,status,metadata,invoice_id,organization_id,provider)
      VALUES($1,$2,$3,$4,$5::jsonb,$6,$7,'mercadopago')`, [...values, invoice.id, invoice.organization_id]);
  }
};

const updateInvoice = async (client, invoice, status, existing) => {
  if (status === 'pending') return;
  // A failed second checkout must not undo another payment's approval.
  if (invoice.status === 'paid' && status !== 'paid') {
    const reversesApprovedPayment = ['refunded', 'charged_back'].includes(status)
      && ['paid', 'success', 'refunded'].includes(existing?.status);
    if (!reversesApprovedPayment) return;
  }
  await client.query(`UPDATE invoices SET status=$2::varchar,
    paid_at=CASE WHEN $2::varchar='paid' THEN COALESCE(paid_at,NOW()) ELSE paid_at END,updated_at=NOW()
    WHERE id=$1 AND organization_id=$3`, [invoice.id, status, invoice.organization_id]);
};

const extendSubscription = async (client, subscription) => {
  const count = Number(subscription.interval_count || 1);
  const type = subscription.interval_type || 'months';
  if (!Number.isInteger(count) || count < 1 || count > 120 || !['days', 'weeks', 'months', 'years'].includes(type)) {
    throw new AppError('Intervalo de suscripción inválido.', 409, 'SAAS_SUBSCRIPTION_INTERVAL_INVALID');
  }
  await client.query(`UPDATE subscriptions SET
    current_period_start=CASE WHEN status IN ('pending_payment','pending','past_due') OR current_period_end <= NOW()
      THEN NOW() ELSE current_period_start END,
    current_period_end=(CASE WHEN status IN ('pending_payment','pending','past_due') THEN NOW()
      ELSE GREATEST(current_period_end,NOW()) END)+($2::text||' '||$3)::interval,
    status='active',
    updated_at=NOW() WHERE id=$1 AND organization_id=$4`, [subscription.id, count, type, subscription.organization_id]);
  await client.query(`UPDATE organizations o SET active_plan_id=$1 WHERE id=$2
    AND NOT EXISTS (SELECT 1 FROM subscriptions newer WHERE newer.organization_id=o.id
      AND newer.status='active' AND newer.current_period_end > NOW()
      AND newer.created_at > (SELECT created_at FROM subscriptions WHERE id=$3))`,
  [subscription.plan_id, subscription.organization_id, subscription.id]);
  await client.query(`INSERT INTO subscription_history(organization_id,subscription_id,change_type)
    VALUES($1,$2,'renewal')`, [subscription.organization_id, subscription.id]);
};

module.exports = { findPayment, findInvoice, recurringInvoice, storePayment, updateInvoice, extendSubscription };
