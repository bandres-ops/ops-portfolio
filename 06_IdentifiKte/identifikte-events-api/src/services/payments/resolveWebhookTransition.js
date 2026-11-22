const { AppError } = require('../../middleware/errorHandler');
const { resolveWebhookState } = require('./webhookStateMachine');
const resolveWebhookTransition = ({
  reconciliation,
  expectedAmount,
  paidAmount,
  payment,
  currentStatus,
  nextStatus,
  isFullRefund,
  isPartialRefund,
  refundEvidenceUnknown,
}) => {
  if (!reconciliation.matched && reconciliation.mismatches.includes('amount')) {
    throw new AppError('El monto pagado no coincide con la inscripcion', 409, 'AMOUNT_MISMATCH', {
      expectedAmount,
      paidAmount,
    });
  }
  if (reconciliation.mismatches.includes('currency')) {
    throw new AppError('La moneda de pago no coincide', 409, 'CURRENCY_MISMATCH');
  }
  if (reconciliation.mismatches.includes('event_id')) {
    throw new AppError('El pago pertenece a otro evento', 409, 'EVENT_MISMATCH');
  }
  const processorFee = reconciliation.processorFee;
  const moneyReleaseDate = payment.money_release_date
    ? new Date(payment.money_release_date).toISOString()
    : null;
  const transition = resolveWebhookState({
    currentStatus,
    nextStatus,
    isFullRefund,
    isPartialRefund,
    refundEvidenceUnknown,
  });
  return { processorFee, moneyReleaseDate, transition };
};
module.exports = { resolveWebhookTransition };
