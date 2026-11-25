const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const openEventOperation = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const result = await db.query(
      `SELECT e.id, e.name, e.organization_id, o.name AS organization_name
       FROM events e
       LEFT JOIN organizations o ON o.id = e.organization_id
       WHERE e.id = $1 AND e.deleted_at IS NULL
       LIMIT 1`,
      [eventId]
    );

    if (result.rows.length === 0) {
      throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
    }

    const event = result.rows[0];
    req.auditEntityId = event.id;
    req.auditEventId = event.id;
    req.auditOrganizationId = event.organization_id;
    req.auditDetails = {
      event_name: event.name,
      target_organization_id: event.organization_id,
      target_organization_name: event.organization_name,
      access_mode: 'support_read_only_entry',
    };

    res.json({ success: true, data: { eventId: event.id } });
  } catch (err) {
    next(err);
  }
};
module.exports = { openEventOperation };
