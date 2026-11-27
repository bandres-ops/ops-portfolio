const { AppError } = require('../../middleware/errorHandler');
const resolveWebhookAdmission = async ({
  resourceId,
  finishReceipt,
  isPayment,
  isChargeback,
  isClaim,
  tokenOrganizationId,
  sellerId,
}) => {
  if (!resourceId) {
    await finishReceipt('ignored');
    return { kind: 'ignored', reason: 'resource_id_missing' };
  }
  if (!isPayment && !isChargeback && !isClaim) {
    await finishReceipt('ignored');
    return { kind: 'ignored', reason: 'unsupported_topic' };
  }
  if (!tokenOrganizationId || !sellerId) {
    const identityError = new AppError(
      'No se pudo verificar la cuenta vendedora de la notificación.',
      503,
      'MERCADOPAGO_SELLER_IDENTITY_UNRESOLVED'
    );
    await finishReceipt('failed', identityError);
    return { kind: 'seller_unresolved', message: identityError.message, code: identityError.code };
  }
  return null;
};
module.exports = { resolveWebhookAdmission };
