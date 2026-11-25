const buildRefundAuditDetails = ({ reservation, refund }) => ({
  reason: reservation.refundRequest.reason,
  provider_payment_id: reservation.providerPaymentId,
  provider_refund_id: refund.id || null,
  amount: reservation.ticket.buyer_total ?? reservation.ticket.ticket_price,
  result: 'refunded',
});
module.exports = { buildRefundAuditDetails };
