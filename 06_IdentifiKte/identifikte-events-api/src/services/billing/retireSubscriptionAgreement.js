const { AppError } = require('../../middleware/errorHandler');

// Confirm retirement before another agreement is created or a free plan applied.
// A timeout must never be treated as proof that the old billing stopped.
const retireSubscriptionAgreement = async (subscription, adapter) => {
  if (subscription.provider_cancelled_at) return;
  const agreement = subscription.provider_subscription_id
    ? { id: subscription.provider_subscription_id }
    : await adapter.findSubscriptionByReference(subscription.id);
  if (!agreement) return;
  if (String(agreement.external_reference || subscription.id) !== String(subscription.id)
    || !agreement.id || !(await adapter.cancelSubscription(agreement.id))) {
    throw new AppError('No se pudo confirmar el cierre del acuerdo anterior.', 502, 'SUBSCRIPTION_CANCELLATION_FAILED');
  }
};

module.exports = { retireSubscriptionAgreement };
