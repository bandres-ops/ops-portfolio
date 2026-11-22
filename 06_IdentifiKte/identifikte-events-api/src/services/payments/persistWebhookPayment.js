const paymentWebhookRepository = require('../../repositories/paymentWebhookRepository');
const { PAYMENT_TRANSITIONS } = require('../paymentAutomationService');
const { recordPaymentAutomationEvent } = require('../paymentAutomationService');
const persistWebhookPayment = async ({
  transition,
  registration,
  payment,
  paymentId,
  client,
  expectedAmount,
  processorFee,
  moneyReleaseDate,
  currentStatus,
  notificationId,
}) => {
  const resolvedStatus = transition.resolvedStatus;
  const paidAt = resolvedStatus === 'paid' ? registration.paid_at || new Date() : registration.paid_at;
  const providerPaymentId = String(payment.id || paymentId);
  const updatedRegistrationResult = await paymentWebhookRepository.updateRegistrationPayment(client, [
    providerPaymentId,
    resolvedStatus,
    paidAt ? new Date(paidAt).toISOString() : null,
    expectedAmount,
    registration.id,
    payment.status || '',
    processorFee,
    moneyReleaseDate,
  ]);
  const negativeTransition =
    resolvedStatus === 'refunded'
      ? PAYMENT_TRANSITIONS.REFUND
      : resolvedStatus === 'charged_back'
      ? PAYMENT_TRANSITIONS.CHARGEBACK
      : null;
  if (negativeTransition && currentStatus !== resolvedStatus) {
    await recordPaymentAutomationEvent({
      client,
      organizationId: registration.organization_id,
      eventId: registration.event_id,
      registrationId: registration.id,
      paymentId: providerPaymentId,
      transitionType: negativeTransition,
      amount:
        updatedRegistrationResult.rows[0]?.buyer_total ??
        updatedRegistrationResult.rows[0]?.ticket_price ??
        expectedAmount,
      occurredAt: new Date(),
      metadata: { source: 'mercadopago_webhook', providerEventId: notificationId || paymentId },
    });
  }
  return { updatedRegistrationResult, providerPaymentId, resolvedStatus };
};
module.exports = { persistWebhookPayment };
