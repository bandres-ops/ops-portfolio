const { AppError } = require('../../middleware/errorHandler');

const reuseSubscriptionCheckout = async (subscription, plan, adapter) => {
  let checkoutUrl = subscription.provider_checkout_url;
  const agreement = subscription.provider_subscription_id
    ? await adapter.getSubscription(subscription.provider_subscription_id)
    : checkoutUrl ? null : await adapter.findSubscriptionByReference(subscription.id);
  if (agreement) {
    if (!agreement.id || (subscription.provider_subscription_id && String(agreement.id) !== String(subscription.provider_subscription_id))
      || String(agreement.external_reference) !== String(subscription.id)) {
      throw new AppError('La suscripción del proveedor no coincide.', 409, 'SAAS_PAYMENT_REFERENCE_MISMATCH');
    }
    // Only a confirmed cancellation permits replacing the provider agreement.
    if (['cancelled', 'canceled'].includes(agreement.status)) return null;
    if (!['pending', 'authorized', 'paused'].includes(agreement.status)) {
      throw new AppError('La suscripción requiere verificación antes de renovar.', 409, 'SUBSCRIPTION_CHECKOUT_PENDING_REVIEW');
    }
    checkoutUrl = agreement.init_point || checkoutUrl;
    if (!checkoutUrl) {
      throw new AppError('El acuerdo de cobro sigue vigente en Mercado Pago. Verificá el pago pendiente antes de crear otro.', 409, 'SUBSCRIPTION_CHECKOUT_PENDING_REVIEW');
    }
  }
  if (!checkoutUrl) return null;
  return { success: true, proratedAmount: Number(plan.price), invoice: null,
    checkoutUrl, reusedPendingSubscription: true };
};

module.exports = { reuseSubscriptionCheckout };
