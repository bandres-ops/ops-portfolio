const { AppError } = require('../../middleware/errorHandler');
const { reuseSubscriptionCheckout } = require('./subscriptionRenewal');
const { retireSubscriptionAgreement } = require('./retireSubscriptionAgreement');

const resolveRenewal = async (client, current, plan, adapter) => {
  if (current && (current.period_has_expired || current.current_billing_mode === 'transactional')) {
    const invoice = await pendingChange(client, current.organization_id, current, plan);
    if (invoice) throw new AppError('El cambio anterior requiere conciliación antes de renovar el acuerdo.',
      409, 'SUBSCRIPTION_PLAN_CHANGE_CONFLICT');
  }
  if (current?.current_billing_mode === 'transactional' && Number(plan.price) > 0) {
    await retireSubscriptionAgreement(current, adapter);
    return { current: null };
  }
  if (!current?.period_has_expired) return { current };
  if (current.plan_id === plan.id) {
    const response = await reuseSubscriptionCheckout(current, plan, adapter);
    if (response) return { response };
  } else await retireSubscriptionAgreement(current, adapter);
  await client.query(`UPDATE subscriptions SET cancel_at_period_end=true,provider_cancelled_at=NOW() WHERE id=$1`, [current.id]);
  return { current: null };
};

const pendingSubscription = async (client, organizationId, plan) => {
  const result = await client.query(`SELECT * FROM subscriptions WHERE organization_id=$1 AND status = 'pending_payment'
    ORDER BY created_at DESC LIMIT 1 FOR UPDATE`, [organizationId]);
  const pending = result.rows[0];
  if (!pending) return null;
  if (pending.plan_id !== plan.id || !pending.provider_checkout_url) {
    throw new AppError('La suscripción está pendiente de verificación. Reintentá más tarde o contactá soporte.', 409, 'SUBSCRIPTION_CHECKOUT_PENDING_REVIEW');
  }
  return { success: true, proratedAmount: Number(plan.price), invoice: null,
    checkoutUrl: pending.provider_checkout_url, reusedPendingSubscription: true };
};

const pendingChange = async (client, organizationId, current, plan) => {
  const result = await client.query(`SELECT * FROM invoices WHERE organization_id=$1 AND subscription_id=$2
    AND plan_change IS NOT NULL AND status IN ('draft','pending') ORDER BY created_at DESC LIMIT 1 FOR UPDATE`, [organizationId, current.id]);
  const invoice = result.rows[0];
  if (invoice && invoice.plan_change.target_plan_id !== plan.id) {
    throw new AppError('Hay otro cambio de plan pendiente de conciliación.', 409, 'SUBSCRIPTION_PLAN_CHANGE_CONFLICT');
  }
  return invoice;
};

const applyFreePlan = async (client, organizationId, current, plan, adapter) => {
  if (current) {
    await retireSubscriptionAgreement(current, adapter);
    await client.query(`UPDATE subscriptions SET plan_id=$1,cancel_at_period_end=true,provider_cancelled_at=NOW(),updated_at=NOW()
      WHERE id=$2 AND organization_id=$3`, [plan.id, current.id, organizationId]);
  }
  await client.query('UPDATE organizations SET active_plan_id=$1 WHERE id=$2', [plan.id, organizationId]);
};

module.exports = { resolveRenewal, pendingSubscription, pendingChange, applyFreePlan };
