const mercadoPagoService = require('../mercadoPagoService');
const { AppError } = require('../../middleware/errorHandler');
const loadWebhookDispute = async ({ isChargeback, resourceId, tenantToken, sellerId }) => {
  const dispute = isChargeback
    ? await mercadoPagoService.fetchChargeback(resourceId, tenantToken, sellerId)
    : await mercadoPagoService.fetchClaim(resourceId, tenantToken);
  let relatedPaymentId = null;
  if (isChargeback) {
    relatedPaymentId = dispute.payment_id || dispute.payments?.find((item) => item?.id)?.id || null;
  } else if (String(dispute.resource || '').toLowerCase() === 'payment' && dispute.resource_id) {
    relatedPaymentId = String(dispute.resource_id);
  }
  if (relatedPaymentId) {
    const relatedPayment = await mercadoPagoService.fetchPayment(relatedPaymentId, tenantToken);
    if (relatedPayment.collector_id != null && String(relatedPayment.collector_id) !== sellerId) {
      throw new AppError(
        'El caso corresponde a otra cuenta vendedora.',
        409,
        'MERCADOPAGO_DISPUTE_SELLER_MISMATCH'
      );
    }
  }
  return { dispute, relatedPaymentId };
};
module.exports = { loadWebhookDispute };
