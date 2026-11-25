const mercadoPagoService = require('../../mercadoPagoService');
const { finalizeRefund } = require('../../refundService');
const { logger } = require('../../../config/logger');
const reconcilePendingRefund = async ({ reservation, eventId, regId, reply }) => {
  // A previous request may have reached Mercado Pago and crashed before
  // local finalization. Query the provider on a later retry, but never
  // submit another refund while the durable request is active.
  if (reservation.providerPaymentId && reservation.tenantToken) {
    try {
      const providerPayment = await mercadoPagoService.fetchPayment(
        reservation.providerPaymentId,
        reservation.tenantToken
      );
      if (mercadoPagoService.mapMercadoPagoStatus(providerPayment.status) === 'refunded') {
        const recovered = await finalizeRefund({
          eventId,
          registrationId: regId,
          organizationId: reservation.ticket.event_organization_id,
          providerPaymentId: reservation.providerPaymentId,
          refund: {},
        });
        return reply({
          success: true,
          status: recovered.status,
          idempotent: true,
          refundId: recovered.refundId || null,
          registration: recovered.registration,
        });
      }
    } catch (error) {
      logger.warn({
        event: 'refund_reconciliation_lookup_failed',
        registrationId: regId,
        organizationId: reservation.ticket.event_organization_id,
        providerPaymentId: reservation.providerPaymentId,
        refundRequestId: reservation.refundRequest?.request_id || null,
        errorCode: error.code,
      });
    }
  }
  return reply(
    {
      success: true,
      status: reservation.status,
      refundRequestId: reservation.refundRequest?.request_id || null,
    },
    202
  );
};
module.exports = { reconcilePendingRefund };
