const { buildRefundReservationResponse } = require('../refunds/buildRefundReservationResponse.js');
const { buildRefundFailureLog } = require('../refunds/buildRefundFailureLog.js');
const { buildRefundAuditDetails } = require('../refunds/buildRefundAuditDetails.js');
const { reconcilePendingRefund } = require('../refunds/reconcilePendingRefund.js');
const { reserveRefund } = require('../../refundService');
const { logger } = require('../../../config/logger');
const mercadoPagoService = require('../../mercadoPagoService');
const { finalizeRefund } = require('../../refundService');
const { isAmbiguousRefundError } = require('../../refundService');
const { REFUND_STATUSES } = require('../../refundService');
const { markRefundOutcome } = require('../../refundService');
const executeRefundRegistration = async (context, { reply, fail }) => {
  try {
    const { eventId, regId } = context.params;
    const reservation = await reserveRefund({
      eventId,
      registrationId: regId,
      actorId: context.user?.id,
      reason: context.body.reason,
    });

    if (reservation.refundRequest) {
      logger.info({
        event: 'refund_requested',
        registrationId: regId,
        organizationId: reservation.ticket.event_organization_id,
        providerPaymentId:
          reservation.providerPaymentId ||
          reservation.ticket.provider_payment_id ||
          reservation.ticket.payment_id,
        refundRequestId: reservation.refundRequest.request_id,
        status: reservation.status,
      });
    }

    if (reservation.idempotent || reservation.status === 'refunded') {
      return reply({ success: true, idempotent: true, status: 'refunded' });
    }
    if (reservation.pending) {
      return await reconcilePendingRefund({ reservation, eventId, regId, reply });
    }
    if (reservation.failed) {
      return reply(buildRefundReservationResponse({ reservation }), reservation.failed ? 409 : 202);
    }

    let refund;
    try {
      // Deliberately outside every database transaction. The durable pending
      // marker and stable provider idempotency key were committed above.
      logger.info({
        event: 'refund_provider_call_started',
        registrationId: regId,
        organizationId: reservation.ticket.event_organization_id,
        providerPaymentId: reservation.providerPaymentId,
        refundRequestId: reservation.refundRequest.request_id,
      });
      refund = await mercadoPagoService.createFullRefund({
        paymentId: reservation.providerPaymentId,
        tenantToken: reservation.tenantToken,
        idempotencyKey: reservation.refundRequest.idempotency_key,
      });
      logger.info({
        event: 'refund_provider_confirmed',
        registrationId: regId,
        organizationId: reservation.ticket.event_organization_id,
        providerPaymentId: reservation.providerPaymentId,
        providerRefundId: refund.id || null,
        refundRequestId: reservation.refundRequest.request_id,
      });
    } catch (error) {
      const outcome = isAmbiguousRefundError(error)
        ? REFUND_STATUSES.REQUIRES_RECONCILIATION
        : REFUND_STATUSES.FAILED;
      await markRefundOutcome({
        eventId,
        registrationId: regId,
        organizationId: reservation.ticket.event_organization_id,
        status: outcome,
        errorCode: error.code,
      });

      logger.warn(buildRefundFailureLog({ outcome, regId, reservation, error }));

      if (outcome === REFUND_STATUSES.REQUIRES_RECONCILIATION) {
        return reply(
          {
            success: true,
            status: outcome,
            refundRequestId: reservation.refundRequest.request_id,
          },
          202
        );
      }
      return fail(error);
    }

    let finalized;
    try {
      finalized = await finalizeRefund({
        eventId,
        registrationId: regId,
        organizationId: reservation.ticket.event_organization_id,
        providerPaymentId: reservation.providerPaymentId,
        refund,
      });
    } catch (error) {
      // The provider already confirmed the operation. Preserve that fact in a
      // short, separate transaction so a crash/DB error cannot cause a blind
      // second provider call on the next request.
      await markRefundOutcome({
        eventId,
        registrationId: regId,
        organizationId: reservation.ticket.event_organization_id,
        status: REFUND_STATUSES.PROVIDER_CONFIRMED,
        providerRefundId: refund.id || null,
      }).catch(() => {});
      return fail(error);
    }

    logger.info({
      event: 'refund_completed',
      registrationId: regId,
      organizationId: reservation.ticket.event_organization_id,
      providerPaymentId: reservation.providerPaymentId,
      providerRefundId: refund.id || null,
      refundRequestId: reservation.refundRequest.request_id,
    });

    context.auditEntityId = regId;
    context.auditDetails = buildRefundAuditDetails({ reservation, refund });

    return reply({
      success: true,
      status: finalized.status,
      refundId: finalized.refundId || null,
      registration: finalized.registration,
    });
  } catch (err) {
    return fail(err);
  }
};
module.exports = { executeRefundRegistration };
