const mercadoPagoService = require('../mercadoPagoService');
const { reconcileProviderSnapshot } = require('../financialLedgerService');
const { getRefundState } = require('./webhookStateMachine');
const prepareWebhookPaymentState = ({ payment, registration, providerRefunds }) => {
  const nextStatus = mercadoPagoService.mapMercadoPagoStatus(payment.status);
  const currentStatus = registration.payment_status;
  const reconciliation = reconcileProviderSnapshot({ registration, payment });
  const expectedAmount = reconciliation.expectedAmount;
  const paidAmount = reconciliation.providerAmount;
  const { confirmedRefundTotal, isPartialRefund, refundEvidenceUnknown, isFullRefund } = getRefundState({
    currentStatus,
    nextStatus,
    providerRefunds,
    expectedAmount,
  });
  return {
    nextStatus,
    currentStatus,
    reconciliation,
    expectedAmount,
    paidAmount,
    confirmedRefundTotal,
    isPartialRefund,
    refundEvidenceUnknown,
    isFullRefund,
  };
};
module.exports = { prepareWebhookPaymentState };
