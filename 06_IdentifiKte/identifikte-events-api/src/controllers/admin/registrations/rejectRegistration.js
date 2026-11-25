const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const { recordAuditLog } = require('../../../services/auditLogger');
const { getRequestIp } = require('../../../services/auditLogger');
const { getRequestUserAgent } = require('../../../services/auditLogger');
const rejectRegistration = async (req, res, next) => {
  try {
    const { eventId, regId: routeRegistrationId, id: legacyRegistrationId } = req.params;
    const regId = routeRegistrationId || legacyRegistrationId;
    const { notes } = req.body;

    const result = await db.withTransaction(async (client) => {
      const updated = await client.query(
        `UPDATE registrations
         SET payment_status = 'failed', updated_at = NOW(), notes = COALESCE($1, notes)
         WHERE id = $2 AND event_id = $3
         RETURNING *`,
        [notes, regId, eventId]
      );

      if (updated.rows.length === 0) {
        throw new AppError('Inscripcion no encontrada', 404, 'NOT_FOUND');
      }

      const rejectionDetails = {
        status: 'rejected',
        registration_name: updated.rows[0].full_name,
        ticket_type: updated.rows[0].ticket_type,
        reason: typeof notes === 'string' && notes.trim() ? notes.trim() : null,
      };

      // A rejection and its reason belong to the same business operation. If
      // either write fails, neither is persisted.
      await recordAuditLog({
        userId: req.user?.id || null,
        role: req.user?.role || null,
        action: 'reject_registration',
        entity: 'registration',
        entityId: updated.rows[0].id,
        eventId,
        organizationId: req.user?.organizationId || null,
        ip: getRequestIp(req),
        userAgent: getRequestUserAgent(req),
        details: rejectionDetails,
        client,
      });

      return updated;
    });

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
};
module.exports = { rejectRegistration };
