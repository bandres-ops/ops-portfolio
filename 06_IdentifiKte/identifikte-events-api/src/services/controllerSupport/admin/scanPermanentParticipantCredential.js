const db = require('../../../config/database');
const { resolveActiveCredential } = require('../../participantCredentialService');
const { toPermanentCredentialRegistrationDTO } = require('./toPermanentCredentialRegistrationDTO.js');
const { buildScannerEventData } = require('./buildScannerEventData.js');
const scanPermanentParticipantCredential = async ({
  eventId,
  eventRow,
  token,
  staffId,
  clientScanId,
  offlineScanTimestamp,
  req,
}) => {
  const outcome = await db.withTransaction(async (client) => {
    const credential = await resolveActiveCredential({
      client,
      organizationId: eventRow.event_org_id,
      token,
    });
    if (!credential) return { status: 'invalid', message: 'QR inválido o no reconocido' };

    if (clientScanId) {
      const previousScan = await client.query(
        `SELECT s.scanned_at, r.id, r.full_name, r.ticket_type, r.payment_status,
                r.checked_in, r.checked_in_at
         FROM scans s INNER JOIN registrations_base r ON r.id = s.registration_id
          WHERE s.event_id = $1 AND s.client_scan_id = $2
            AND r.participant_profile_id=$3 AND r.organization_id=$4
            AND r.payment_status='paid' AND r.deleted_at IS NULL LIMIT 1`,
        [eventId, clientScanId, credential.participant_profile_id, eventRow.event_org_id]
      );
      if (previousScan.rows[0]) {
        return {
          status: 'valid',
          message: 'Ingreso ya sincronizado correctamente',
          idempotent: true,
          checkedInAt: previousScan.rows[0].checked_in_at,
          registration: toPermanentCredentialRegistrationDTO(previousScan.rows[0]),
        };
      }
    }

    const registrationsResult = await client.query(
      `SELECT id, full_name, ticket_type, payment_status, checked_in, checked_in_at
       FROM registrations_base
       WHERE event_id = $1 AND organization_id = $2 AND participant_profile_id = $3
         AND deleted_at IS NULL
       ORDER BY created_at ASC, id ASC
       LIMIT 2`,
      [eventId, eventRow.event_org_id, credential.participant_profile_id]
    );
    if (registrationsResult.rows.length === 0) {
      return {
        status: 'no_registration',
        message: 'Participante reconocido, pero sin inscripción para este evento',
        participant: { full_name: credential.full_name },
      };
    }
    if (registrationsResult.rows.length > 1) {
      return {
        status: 'invalid',
        message: 'No se pudo determinar una inscripción única. Contacta a la organización.',
      };
    }

    const candidate = registrationsResult.rows[0];
    if (candidate.payment_status !== 'paid') {
      return {
        status: 'unpaid',
        message:
          candidate.payment_status === 'charged_back'
            ? 'El ticket fue anulado por un contracargo'
            : ['refunded', 'cancelled'].includes(candidate.payment_status)
            ? 'El ticket fue cancelado o reembolsado'
            : 'La inscripción aún no está paga',
        registration: toPermanentCredentialRegistrationDTO(candidate),
      };
    }

    const updateResult = await client.query(
      `UPDATE registrations_base
       SET checked_in = TRUE,
           checked_in_at = COALESCE($5::timestamptz, NOW()),
           updated_at = NOW()
       WHERE id = $1 AND event_id = $2 AND organization_id = $3
         AND participant_profile_id = $4 AND payment_status = 'paid'
         AND checked_in = FALSE AND deleted_at IS NULL
       RETURNING id, full_name, ticket_type, payment_status, checked_in, checked_in_at`,
      [
        candidate.id,
        eventId,
        eventRow.event_org_id,
        credential.participant_profile_id,
        offlineScanTimestamp?.toISOString() || null,
      ]
    );

    if (updateResult.rows[0]) {
      const registration = updateResult.rows[0];
      await client.query(
        `INSERT INTO scans (event_id, staff_id, registration_id, scanned_at, client_scan_id)
         VALUES ($1, $2, $3, COALESCE($4::timestamptz, NOW()), $5)`,
        [eventId, staffId, registration.id, offlineScanTimestamp?.toISOString() || null, clientScanId || null]
      );
      return {
        status: 'valid',
        message: 'Ingreso validado correctamente',
        registration,
        credentialId: credential.credential_id,
      };
    }

    const latest = await client.query(
      `SELECT id, full_name, ticket_type, payment_status, checked_in, checked_in_at
       FROM registrations_base
       WHERE id = $1 AND event_id = $2 AND organization_id = $3
         AND participant_profile_id = $4 AND deleted_at IS NULL`,
      [candidate.id, eventId, eventRow.event_org_id, credential.participant_profile_id]
    );
    if (latest.rows[0]?.checked_in) {
      return { status: 'already_used', message: 'El QR ya fue utilizado', registration: latest.rows[0] };
    }
    return { status: 'invalid', message: 'QR inválido o no reconocido' };
  });

  const { credentialId: auditCredentialId, ...publicOutcome } = outcome;
  if (outcome.status === 'valid' && outcome.registration?.id && !outcome.idempotent) {
    req.auditEntityId = outcome.registration.id;
    req.auditDetails = {
      checkin_method: 'QR_PERMANENT',
      credential_type: 'physical',
      participant_credential_id: auditCredentialId,
    };
  }

  return {
    ...publicOutcome,
    ...(publicOutcome.registration
      ? { registration: toPermanentCredentialRegistrationDTO(publicOutcome.registration) }
      : {}),
    ...buildScannerEventData(eventRow),
  };
};
module.exports = { scanPermanentParticipantCredential };
