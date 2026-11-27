const { runWithGlobalContext } = require('../../middleware/tenantContext');
const { executeWebhookUseCase } = require('./executeWebhookUseCase');
const processMercadoPagoWebhook = async ({
  resourceId,
  eventType,
  notificationId,
  sellerUserId,
  requestId,
  body,
  correlationId,
}) =>
  runWithGlobalContext(
    {
      actor: { type: 'internal_webhook', name: 'mercadopago-ticketing-webhook' },
      reason: 'ticketing-provider-webhook',
    },
    () =>
      executeWebhookUseCase({
        resourceId,
        eventType,
        notificationId,
        sellerUserId,
        requestId,
        body,
        correlationId,
      })
  );
module.exports = { processMercadoPagoWebhook };
