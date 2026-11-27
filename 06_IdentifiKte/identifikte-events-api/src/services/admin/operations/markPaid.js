const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const { ensureRegistrationQrCode } = require('../../registrationQrCode');
const { queueRegistrationQrEmail } = require('../../registrationEmail');
const { assertManualOperationsAllowed } = require('../../emergencyControlService');
const { recordManualPaymentApproval } = require('../../financialLedgerService');
const { quoteRegistrationCommission } = require('../../billing/organizationCommission');
const { FINANCIALLY_PAID_STATUSES } = require('../../metricsDefinitions');
const {
  buildEventFromRegistrationRow,
} = require('../../controllerSupport/admin/buildEventFromRegistrationRow.js');
const executeMarkPaid = async (context, { reply, fail }) => {
  const client = await db.pool.connect();

  try {
    const { eventId, regId } = context.params;
    const { notes } = context.body;

    await client.query('BEGIN');

    const currentRegistrationResult = await client.query(
      `
        SELECT
          r.*,
          e.id AS event_id,
          e.name AS event_name,
          e.slug AS event_slug,
          e.start_date AS event_start_date,
          e.end_date AS event_end_date,
          e.location AS event_location,
          e.settings AS event_settings
        FROM registrations r
        INNER JOIN events e ON e.id = r.event_id
        WHERE r.id = $1 AND e.id = $2
        LIMIT 1
        FOR UPDATE
      `,
      [regId, eventId]
    );

    const currentRegistration = currentRegistrationResult.rows[0];

    if (!currentRegistration) {
      throw new AppError('Inscripcion no encontrada', 404, 'NOT_FOUND');
    }

    // Estrategia Superior: Early Return (Short-Circuit)
    // Evita I/O innecesario, previene MVCC bloat en PostgreSQL y garantiza idempotencia absoluta
    if (FINANCIALLY_PAID_STATUSES.includes(currentRegistration.payment_status)) {
      await client.query('ROLLBACK');
      return reply({
        success: true,
        data: {
          registration: currentRegistration,
          qrGenerated: false,
          qrEmailQueued: false,
          deliveryMethod: 'already_paid',
        },
      });
    }

    // Capacity check is now delegated to PostgreSQL triggers to prevent race conditions
    const commission = await quoteRegistrationCommission(currentRegistration, eventId, client);

    const result = await client.query(
      `UPDATE registrations
       SET payment_status = 'paid', paid_at = NOW(), notes = COALESCE($1, notes), updated_at = NOW(),
           approved_by = $4, approved_at = NOW(), registration_source = COALESCE(registration_source, 'manual'),
           payment_method = COALESCE(payment_method, 'other'), manual_reason = COALESCE(manual_reason, 'OTRO'),
           manual_created_by = COALESCE(manual_created_by, $4), manual_created_at = COALESCE(manual_created_at, NOW()),
           payment_provider = 'manual', identifikte_fee_amount = $5, identifikte_fee_percent = $6,
           additional_data = COALESCE(additional_data,'{}'::jsonb) || $7::jsonb
       WHERE id = $2 AND event_id = $3
       RETURNING *`,
      [notes, regId, eventId, context.user.id, commission.amount, commission.feePercent,
        JSON.stringify({ organization_commission_snapshot: commission.snapshot })]
    );

    const paidRegistration = result.rows[0] || currentRegistration;
    const qrResult = await ensureRegistrationQrCode(client, paidRegistration);
    let qrEmailQueued = false;

    context.auditEntityId = paidRegistration.id;
    context.auditDetails = {
      previous_payment_status: currentRegistration.payment_status,
      next_payment_status: 'paid',
    };

    if (currentRegistration.payment_status !== 'paid' || !currentRegistration.qr_code) {
      await queueRegistrationQrEmail(
        {
          registration: {
            ...paidRegistration,
            ...currentRegistration,
            qr_code: qrResult.qrCode,
            qr_image_url: qrResult.qrImageUrl,
          },
          event: context.event,
          qrKey: qrResult.qrKey,
        },
        { client, correlationId: context.correlationId }
      );
      qrEmailQueued = true;
    }

    // Un estado final nunca puede volver a habilitarse mediante una aprobación
    // manual: preserva la invalidez del QR y evita revivir cupos liberados.
    if (
      ['refunded', 'cancelled', 'canceled', 'charged_back', 'chargeback', 'failed'].includes(
        currentRegistration.payment_status
      )
    ) {
      throw new AppError(
        'No se puede aprobar una entrada cancelada, reembolsada, rechazada o con contracargo.',
        409,
        'TERMINAL_REGISTRATION_STATUS'
      );
    }

    await assertManualOperationsAllowed(client, {
      organizationId: currentRegistration.organization_id,
      eventId,
    });

    await recordManualPaymentApproval({
      registration: paidRegistration,
      event: context.event || buildEventFromRegistrationRow(currentRegistration),
      actorId: context.user?.id,
      client,
    });

    await client.query('COMMIT');

    reply({
      success: true,
      data: {
        registration: {
          ...paidRegistration,
          ...currentRegistration,
          qr_code: qrResult.qrCode,
          qr_image_url: qrResult.qrImageUrl,
        },
        qrGenerated: true,
        qrEmailQueued,
        deliveryMethod: 'email-queue',
      },
    });
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore rollback errors.
    }

    if (err?.message && err.message.includes('SOLD_OUT_TRIGGER')) {
      return fail(new AppError('No hay cupos disponibles. El evento está lleno.', 409, 'SOLD_OUT'));
    }

    fail(err);
  } finally {
    client.release();
  }
};
module.exports = { executeMarkPaid };
