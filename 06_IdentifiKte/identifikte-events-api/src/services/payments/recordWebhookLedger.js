const { recordProviderPaymentEvent } = require('../financialLedgerService');
const { buildEventFromRegistrationRow } = require('./webhookEventData');
const { recordPartialProviderRefunds } = require('../financialLedgerService');
const recordWebhookLedger = async ({
  updatedRegistrationResult,
  registration,
  payment,
  notificationId,
  paymentId,
  providerPaymentId,
  resolvedStatus,
  processorFee,
  client,
  isPartialRefund,
  refundEvidenceUnknown,
  providerRefunds,
}) => {
  await recordProviderPaymentEvent({
    registration: updatedRegistrationResult.rows[0],
    event: buildEventFromRegistrationRow(registration),
    payment,
    providerEventId: notificationId || paymentId,
    providerPaymentId,
    resolvedStatus,
    processorFee,
    client,
  });
  if (isPartialRefund || refundEvidenceUnknown) {
    await recordPartialProviderRefunds({
      registration: updatedRegistrationResult.rows[0],
      event: buildEventFromRegistrationRow(registration),
      refunds: providerRefunds,
      providerPaymentId,
      client,
    });
  } else if (resolvedStatus === 'refunded') {
    await recordPartialProviderRefunds({
      registration: updatedRegistrationResult.rows[0],
      event: buildEventFromRegistrationRow(registration),
      refunds: providerRefunds,
      providerPaymentId,
      client,
      recordLedger: false,
      stateOverride: 'full',
    });
  }
};
module.exports = { recordWebhookLedger };
