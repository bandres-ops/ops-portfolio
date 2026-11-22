const mercadoPagoService = require('../mercadoPagoService');
const { AppError } = require('../../middleware/errorHandler');
const loadWebhookProviderPayment = async ({ resourceId, tenantToken, sellerId }) => {
  const paymentId = resourceId;
  const payment = await mercadoPagoService.fetchPayment(paymentId, tenantToken);
  if (payment.collector_id != null && String(payment.collector_id) !== sellerId) {
    throw new AppError('El pago pertenece a otra cuenta vendedora.', 409, 'MERCADOPAGO_COLLECTOR_MISMATCH');
  }
  const referenceId = mercadoPagoService.getPaymentReferenceId(payment);
  if (!referenceId) {
    throw new AppError('Mercado Pago no envio una referencia valida', 400, 'MERCADOPAGO_REFERENCE_REQUIRED');
  }
  const providerRefunds = referenceId.startsWith('WALLET_')
    ? []
    : await mercadoPagoService.fetchPaymentRefunds(paymentId, tenantToken);
  return { paymentId, payment, referenceId, providerRefunds };
};
module.exports = { loadWebhookProviderPayment };
