const crypto = require('node:crypto');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { recordProviderPaymentEvent } = require('./financialLedgerService');
const { PAYMENT_TRANSITIONS, recordPaymentAutomationEvent } = require('./paymentAutomationService');
const { decryptIfEncrypted } = require('./cryptoService');

const REFUND_REQUEST_KEY = 'refund_request';
const REFUND_STATUSES = Object.freeze({
  PENDING: 'pending',
  PROVIDER_CONFIRMED: 'provider_confirmed',
  COMPLETED: 'completed',
  FAILED: 'failed',
  REQUIRES_RECONCILIATION: 'requires_reconciliation',
});

const activeRefundStatuses = new Set([
  REFUND_STATUSES.PENDING,
  REFUND_STATUSES.PROVIDER_CONFIRMED,
  REFUND_STATUSES.REQUIRES_RECONCILIATION,
]);

const getRefundRequest = (additionalData) => {
  if (!additionalData || typeof additionalData !== 'object' || Array.isArray(additionalData)) return null;
  const value = additionalData[REFUND_REQUEST_KEY];
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
};

const buildRefundRequest = ({ actorId, reason, existing = null }) => ({
  request_id: existing?.request_id || crypto.randomUUID(),
  idempotency_key: existing?.idempotency_key || null,
  status: REFUND_STATUSES.PENDING,
  actor_id: actorId || existing?.actor_id || null,
  reason: reason ? String(reason).slice(0, 500) : existing?.reason || null,
  requested_at: existing?.requested_at || new Date().toISOString(),
  provider_refund_id: existing?.provider_refund_id || null,
});

const withRegistrationTransaction = (callback) => db.withTransaction(callback);

const reserveRefund = async ({ eventId, registrationId, actorId, reason }) => withRegistrationTransaction(async (client) => {
  const result = await client.query(
    `SELECT r.*, e.organization_id AS event_organization_id,
            bd.mp_access_token
     FROM registrations_base r
     INNER JOIN events e ON e.id = r.event_id
     LEFT JOIN billing_details bd ON bd.organization_id = e.organization_id
     WHERE r.id = $1 AND r.event_id = $2
     FOR UPDATE`,
    [registrationId, eventId]
  );

  if (result.rows.length === 0) {
    throw new AppError('Inscripción no encontrada', 404, 'NOT_FOUND');
  }

  const ticket = result.rows[0];
  const tenantToken = decryptIfEncrypted(ticket.mp_access_token);
  delete ticket.mp_access_token;
  const existing = getRefundRequest(ticket.additional_data);
  const providerPaymentId = String(ticket.provider_payment_id || ticket.payment_id || '').trim();

  if (ticket.payment_status === 'refunded') {
    return { status: 'refunded', idempotent: true, ticket };
  }

  if (existing?.status === REFUND_STATUSES.COMPLETED) {
    return ticket.payment_status === 'refunded'
      ? { status: 'refunded', idempotent: true, ticket }
      : {
        status: REFUND_STATUSES.PROVIDER_CONFIRMED,
        pending: true,
        refundRequest: existing,
        ticket,
        providerPaymentId,
        tenantToken,
      };
  }

  if (existing && activeRefundStatuses.has(existing.status)) {
    return {
      status: existing.status,
      pending: true,
      refundRequest: existing,
      ticket,
      providerPaymentId,
      tenantToken,
    };
  }

  if (existing?.status === REFUND_STATUSES.FAILED) {
    return { status: REFUND_STATUSES.FAILED, failed: true, refundRequest: existing, ticket };
  }

  if (ticket.payment_status !== 'paid') {
    throw new AppError('Solo se puede reembolsar una entrada pagada', 409, 'REFUND_REQUIRES_PAID');
  }
  if (ticket.checked_in) {
    throw new AppError('No se puede reembolsar una entrada que ya fue utilizada', 409, 'TICKET_ALREADY_USED');
  }

  if (!providerPaymentId) {
    throw new AppError('La entrada no tiene un pago de Mercado Pago reembolsable', 409, 'REFUND_PAYMENT_NOT_FOUND');
  }
  if (String(ticket.payment_provider || 'mercadopago').toLowerCase() !== 'mercadopago') {
    throw new AppError('Esta entrada no fue cobrada por Mercado Pago', 409, 'REFUND_PROVIDER_UNSUPPORTED');
  }
  if (!tenantToken) {
    throw new AppError('La cuenta de Mercado Pago de la organización no está conectada', 409, 'MP_NOT_CONNECTED');
  }

  const idempotencyKey = `registration:${registrationId}:full-refund`;
  const refundRequest = {
    ...buildRefundRequest({ actorId, reason, existing }),
    idempotency_key: idempotencyKey,
  };

  const updated = await client.query(
    `UPDATE registrations_base
     SET additional_data = jsonb_set(
       COALESCE(additional_data, '{}'::jsonb),
       '{refund_request}',
       $3::jsonb,
       true
     ), updated_at = NOW()
     WHERE id = $1 AND event_id = $2
     RETURNING *`,
    [registrationId, eventId, JSON.stringify(refundRequest)]
  );

  return {
    status: REFUND_STATUSES.PENDING,
    ticket: { ...ticket, ...updated.rows[0] },
    refundRequest,
    providerPaymentId,
    tenantToken,
  };
});

const finalizeRefund = async ({ eventId, registrationId, organizationId, providerPaymentId, refund }) => (
  db.withTenantTransaction(organizationId, async (client) => {
    const result = await client.query(
      `SELECT r.*, e.organization_id AS event_organization_id
       FROM registrations_base r
       INNER JOIN events e ON e.id = r.event_id
       WHERE r.id = $1 AND r.event_id = $2
       FOR UPDATE`,
      [registrationId, eventId]
    );
    if (result.rows.length === 0) throw new AppError('Inscripción no encontrada', 404, 'NOT_FOUND');

    const ticket = result.rows[0];
    const existing = getRefundRequest(ticket.additional_data) || {};
    const providerRefundId = refund?.id ? String(refund.id) : existing.provider_refund_id || null;
    const completedRequest = {
      ...existing,
      status: REFUND_STATUSES.COMPLETED,
      completed_at: new Date().toISOString(),
      provider_refund_id: providerRefundId,
    };

    if (ticket.payment_status === 'refunded') {
      const updated = await client.query(
        `UPDATE registrations_base
         SET additional_data = jsonb_set(COALESCE(additional_data, '{}'::jsonb), '{refund_request}', $3::jsonb, true),
             updated_at = NOW()
         WHERE id = $1 AND event_id = $2
         RETURNING *`,
        [registrationId, eventId, JSON.stringify(completedRequest)]
      );
      return { status: 'refunded', idempotent: true, registration: updated.rows[0], refundId: providerRefundId };
    }

    const updatedResult = await client.query(
      `UPDATE registrations_base
       SET payment_status = 'refunded',
           qr_code = NULL,
           qr_image_url = NULL,
           additional_data = jsonb_set(COALESCE(additional_data, '{}'::jsonb), '{refund_request}', $3::jsonb, true),
           updated_at = NOW()
       WHERE id = $1 AND event_id = $2 AND payment_status = 'paid'
       RETURNING *`,
      [registrationId, eventId, JSON.stringify(completedRequest)]
    );

    if (!updatedResult.rows[0]) {
      throw new AppError('El estado de la entrada cambió durante el reembolso', 409, 'REFUND_STATE_CHANGED');
    }

    const updatedRegistration = {
      ...updatedResult.rows[0],
      organization_id: ticket.event_organization_id,
    };
    await recordProviderPaymentEvent({
      registration: updatedRegistration,
      event: { id: eventId, organization_id: ticket.event_organization_id },
      payment: {
        id: providerPaymentId,
        status: 'refunded',
        transaction_amount: ticket.buyer_total ?? ticket.ticket_price,
        currency_id: ticket.currency || 'ARS',
      },
      providerEventId: providerRefundId || `refund:${registrationId}`,
      providerPaymentId,
      resolvedStatus: 'refunded',
      processorFee: ticket.processor_fee,
      client,
    });

    await recordPaymentAutomationEvent({
      client,
      organizationId: ticket.event_organization_id,
      eventId,
      registrationId,
      paymentId: providerPaymentId,
      transitionType: PAYMENT_TRANSITIONS.REFUND,
      amount: ticket.buyer_total ?? ticket.ticket_price,
      occurredAt: new Date(),
      metadata: { source: 'manual_refund', providerRefundId },
    });

    return { status: 'refunded', registration: updatedRegistration, refundId: providerRefundId };
  })
);

const markRefundOutcome = async ({ eventId, registrationId, organizationId, status, errorCode = null, providerRefundId = null }) => (
  db.withTenantTransaction(organizationId, async (client) => {
    const result = await client.query(
      `SELECT payment_status, additional_data
       FROM registrations_base
       WHERE id = $1 AND event_id = $2
       FOR UPDATE`,
      [registrationId, eventId]
    );
    if (!result.rows[0]) throw new AppError('Inscripción no encontrada', 404, 'NOT_FOUND');

    const current = getRefundRequest(result.rows[0].additional_data) || {};
    const nextStatus = result.rows[0].payment_status === 'refunded'
      ? REFUND_STATUSES.COMPLETED
      : status;
    const nextRequest = {
      ...current,
      status: nextStatus,
      last_error_code: errorCode || current.last_error_code || null,
      provider_refund_id: providerRefundId || current.provider_refund_id || null,
      updated_at: new Date().toISOString(),
    };
    await client.query(
      `UPDATE registrations_base
       SET additional_data = jsonb_set(COALESCE(additional_data, '{}'::jsonb), '{refund_request}', $3::jsonb, true),
           updated_at = NOW()
       WHERE id = $1 AND event_id = $2`,
      [registrationId, eventId, JSON.stringify(nextRequest)]
    );
    return { status: nextStatus, providerRefundId: nextRequest.provider_refund_id };
  })
);

const isAmbiguousRefundError = (error) => [
  'MERCADOPAGO_TIMEOUT',
  'MERCADOPAGO_REFUND_RECONCILIATION_REQUIRED',
].includes(error?.code);

module.exports = {
  REFUND_STATUSES,
  getRefundRequest,
  reserveRefund,
  finalizeRefund,
  markRefundOutcome,
  isAmbiguousRefundError,
};
