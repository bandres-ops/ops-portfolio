const { REFUND_STATUSES } = require('../../refundService');
const buildRefundFailureLog = ({ outcome, regId, reservation, error }) => ({
  event:
    outcome === REFUND_STATUSES.REQUIRES_RECONCILIATION ? 'refund_reconciliation_required' : 'refund_failed',
  registrationId: regId,
  organizationId: reservation.ticket.event_organization_id,
  providerPaymentId: reservation.providerPaymentId,
  refundRequestId: reservation.refundRequest.request_id,
  errorCode: error.code,
});
module.exports = { buildRefundFailureLog };
