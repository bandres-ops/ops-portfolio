const db = require('../config/database');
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
        `SELECT r.id, r.event_id, r.organization_id, r.participant_profile_id
         FROM registrations_base r
         JOIN events_base e ON e.id=r.event_id AND e.organization_id=r.organization_id
         WHERE r.id=$1 AND r.event_id=$2 AND r.organization_id=$3
         FOR UPDATE OF r`,
        [req.params.regId, req.params.eventId, organizationId]
      );
      const registration = registrationResult.rows[0];
      if (!registration) throw new AppError('Inscripción no encontrada', 404, 'REGISTRATION_NOT_FOUND');
      if (registration.participant_profile_id) {
        throw new AppError('La inscripción ya tiene un perfil asociado.', 409, 'REGISTRATION_PROFILE_ALREADY_LINKED');
      }

      const profileResult = await client.query(
        `SELECT id, full_name FROM organization_participant_profiles
         WHERE id=$1 AND organization_id=$2 FOR KEY SHARE`,
        [req.body.participantProfileId, organizationId]
      );
      const profile = profileResult.rows[0];
      if (!profile) throw new AppError('Perfil no encontrado en esta organización.', 404, 'PARTICIPANT_PROFILE_NOT_FOUND');

      const update = await client.query(
        `UPDATE registrations_base
         SET participant_profile_id=$1, updated_at=NOW()
         WHERE id=$2 AND event_id=$3 AND organization_id=$4 AND participant_profile_id IS NULL
         RETURNING id, participant_profile_id`,
        [profile.id, registration.id, registration.event_id, organizationId]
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
        details: { participant_profile_id: profile.id },
        client,
      });

      return { registrationId: registration.id, participantProfileId: profile.id, participantName: profile.full_name };
    });

    res.json({ success: true, data: linked });
  } catch (error) { next(error); }
};

module.exports = { linkRegistrationProfile };
