const db = require('../config/database');
const { assertCompatibleDocumentLink } = require('../services/identity/profileDocumentChecks');
const { AppError } = require('../middleware/errorHandler');
const { recordAuditLog, getRequestIp, getRequestUserAgent } = require('../services/auditLogger');

const linkRegistrationProfile = async (req, res, next) => {
  try {
    const organizationId = req.user?.organizationId;
    const actor = req.user;
    if (!organizationId || !actor?.id || !['owner', 'admin'].includes(actor.role)) {
      throw new AppError('No autorizado', 403, 'FORBIDDEN');
    }

    const linked = await db.withTenantTransaction(organizationId, async (client) => {
      const registrationResult = await client.query(
        `SELECT r.id, r.event_id, r.organization_id, r.participant_profile_id, r.checked_in,r.additional_data
         FROM registrations_base r
         JOIN events_base e ON e.id=r.event_id AND e.organization_id=r.organization_id
         WHERE r.id=$1 AND r.event_id=$2 AND r.organization_id=$3
         FOR UPDATE OF r`,
        [req.params.regId, req.params.eventId, organizationId]
      );
      const registration = registrationResult.rows[0];
      if (!registration) throw new AppError('Inscripción no encontrada', 404, 'REGISTRATION_NOT_FOUND');
      if (registration.participant_profile_id) {
        if (req.body.previousProfileId !== registration.participant_profile_id || !req.body.reason) {
          throw new AppError('Confirmá el perfil actual y el motivo para corregir esta vinculación.', 409, 'REGISTRATION_PROFILE_ALREADY_LINKED');
        }
        await client.query('SELECT id FROM organization_participant_profiles WHERE id=$1 AND organization_id=$2 FOR UPDATE', [registration.participant_profile_id, organizationId]);
        const used = await client.query(
          `SELECT EXISTS(SELECT 1 FROM registration_kit_pickups WHERE registration_id=$1 AND organization_id=$2)
             OR EXISTS(SELECT 1 FROM attendance_control_presence WHERE registration_id=$1 AND organization_id=$2)
             OR EXISTS(SELECT 1 FROM participant_credentials WHERE participant_profile_id=$3 AND organization_id=$2)
             AS has_history`,
          [registration.id, organizationId, registration.participant_profile_id],
        );
        if (registration.checked_in || used.rows[0]?.has_history) {
          throw new AppError('No se puede cambiar la identidad de una inscripción con ingresos, kit o credenciales. Se conserva su historial.', 409, 'REGISTRATION_IDENTITY_HAS_HISTORY');
        }
      }

      const profileResult = await client.query(
        `SELECT id, full_name,card_data FROM organization_participant_profiles
         WHERE id=$1 AND organization_id=$2 FOR UPDATE`,
        [req.body.participantProfileId, organizationId]
      );
      const profile = profileResult.rows[0];
      if (!profile) throw new AppError('Perfil no encontrado en esta organización.', 404, 'PARTICIPANT_PROFILE_NOT_FOUND');
      await assertCompatibleDocumentLink(client,organizationId,profile,registration);

      const update = await client.query(
        `UPDATE registrations_base
         SET participant_profile_id=$1, updated_at=NOW()
         WHERE id=$2 AND event_id=$3 AND organization_id=$4 AND participant_profile_id IS NOT DISTINCT FROM $5::uuid
         RETURNING id, participant_profile_id`,
        [profile.id, registration.id, registration.event_id, organizationId, registration.participant_profile_id]
      );
      if (update.rowCount !== 1) {
        throw new AppError('La inscripción ya fue vinculada por otra persona.', 409, 'REGISTRATION_PROFILE_LINK_CONFLICT');
      }

      await recordAuditLog({
        userId: actor.id,
        role: actor.role,
        action: 'registration_profile_linked',
        entity: 'registration',
        entityId: registration.id,
        eventId: registration.event_id,
        organizationId,
        ip: getRequestIp(req),
        userAgent: getRequestUserAgent(req),
        details: { participant_profile_id: profile.id, previous_participant_profile_id: registration.participant_profile_id, reason: req.body.reason || null },
        client,
      });

      return { registrationId: registration.id, participantProfileId: profile.id, participantName: profile.full_name };
    });

    res.json({ success: true, data: linked });
  } catch (error) { next(error); }
};

module.exports = { linkRegistrationProfile };

