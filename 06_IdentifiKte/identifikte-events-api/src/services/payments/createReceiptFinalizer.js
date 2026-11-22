const { finishWebhookReceipt } = require('../providerWebhookReceiptService');
const { logger } = require('../../config/logger');
const createReceiptFinalizer = ({ webhookReceiptId }) => {
  const finishReceipt = async (status, error, transactionClient = null) => {
    try {
      await finishWebhookReceipt(webhookReceiptId, status, error, { client: transactionClient });
    } catch (receiptError) {
      logger.warn({ err: receiptError, webhookReceiptId }, 'Unable to finalize Mercado Pago webhook receipt');
    }
  };
  return finishReceipt;
};
module.exports = { createReceiptFinalizer };
