const { AppError } = require('../../middleware/errorHandler');
const Adapter = require('./mercadoPagoAdapter');
const { minorUnits } = require('./saasPaymentValidation');

const assertTerms = (terms) => {
  if (!terms || minorUnits(terms.amount) === null || terms.currency !== 'ARS'
    || !Number.isInteger(Number(terms.interval_count)) || Number(terms.interval_count) < 1
    || Number(terms.interval_count) > 120 || !['days', 'weeks', 'months', 'years'].includes(terms.interval_type)) {
    throw new AppError('El contrato de suscripción requiere verificación.', 409, 'SUBSCRIPTION_CONTRACT_REVIEW');
  }
  return terms;
};

const resolveTerms = async (subscription) => {
  if (subscription.contract_terms) return assertTerms(subscription.contract_terms);
  const adapter = new Adapter();
  const agreement = subscription.provider_subscription_id
    ? await adapter.getSubscription(subscription.provider_subscription_id)
    : await adapter.findSubscriptionByReference(subscription.id);
  if (!agreement || String(agreement.external_reference) !== String(subscription.id)
    || (subscription.provider_subscription_id && String(agreement.id) !== String(subscription.provider_subscription_id))) {
    throw new AppError('No se pudo verificar el acuerdo histórico.', 409, 'SUBSCRIPTION_CONTRACT_REVIEW');
  }
  return assertTerms({ amount: String(agreement.auto_recurring?.transaction_amount),
    currency: agreement.auto_recurring?.currency_id, interval_count: agreement.auto_recurring?.frequency,
    interval_type: agreement.auto_recurring?.frequency_type });
};

const applyInvoicePlan = async (client, invoice) => {
  const change = invoice.plan_change;
  if (!change || change.applied_at) return;
  assertTerms(change);
  const { rows } = await client.query('SELECT * FROM subscriptions WHERE id=$1 AND organization_id=$2 FOR UPDATE',
    [invoice.subscription_id, invoice.organization_id]);
  const subscription = rows[0];
  if (!subscription || subscription.plan_id !== change.previous_plan_id || subscription.cancel_at_period_end) {
    throw new AppError('El cambio de plan necesita conciliación antes de aplicarse.', 409, 'SUBSCRIPTION_PLAN_CHANGE_CONFLICT');
  }
  const adapter = new Adapter();
  const agreement = subscription.provider_subscription_id ? { id: subscription.provider_subscription_id }
    : await adapter.findSubscriptionByReference(subscription.id);
  if (!agreement?.id) throw new AppError('El acuerdo de cobro necesita conciliación.', 409, 'SUBSCRIPTION_CONTRACT_REVIEW');
  await adapter.updateSubscriptionAmount(agreement.id, change);
  await client.query(`UPDATE subscriptions SET plan_id=$1,contract_terms=$2::jsonb,
    current_period_start=CASE WHEN current_period_end<=NOW() THEN NOW() ELSE current_period_start END,
    current_period_end=CASE WHEN current_period_end<=NOW() THEN NOW()+($5::text||' '||$6)::interval ELSE current_period_end END,
    updated_at=NOW()
    WHERE id=$3 AND organization_id=$4`, [change.target_plan_id, JSON.stringify(change), subscription.id, invoice.organization_id,
    Number(change.interval_count), change.interval_type]);
  await client.query('UPDATE organizations SET active_plan_id=$1 WHERE id=$2', [change.target_plan_id, invoice.organization_id]);
  await client.query(`UPDATE invoices SET plan_change=plan_change||jsonb_build_object('applied_at',NOW()) WHERE id=$1`, [invoice.id]);
};

module.exports = { assertTerms, resolveTerms, applyInvoicePlan };
