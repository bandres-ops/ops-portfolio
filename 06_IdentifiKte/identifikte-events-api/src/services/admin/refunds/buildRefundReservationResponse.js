const buildRefundReservationResponse = ({ reservation }) => ({
  success: false,
  status: reservation.status,
  refundRequestId: reservation.refundRequest?.request_id || null,
});
module.exports = { buildRefundReservationResponse };
