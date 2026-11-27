const { claimWebhookReceipt } = require('../providerWebhookReceiptService');
const { WEBHOOK_RECEIPT_DOMAINS } = require('../paymentContexts');
const crypto = require('crypto');
const claimProviderNotification = async ({
  notificationId,
  resourceId,
  isPayment,
  requestId,
  eventType,
  body,
  client,
}) => {
  const claim = await claimWebhookReceipt(
    {
      provider: 'mercadopago',
      domain: WEBHOOK_RECEIPT_DOMAINS.ticketing,
      providerEventId: notificationId || resourceId || crypto.randomUUID(),
      providerPaymentId: isPayment ? resourceId : null,
      requestId: requestId,
      eventType,
      body,
    },
    { client }
  );
  return claim;
};
module.exports = { claimProviderNotification };
