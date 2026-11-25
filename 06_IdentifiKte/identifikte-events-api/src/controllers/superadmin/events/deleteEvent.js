const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const deleteEvent = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    let query = `UPDATE events SET status = 'archived', deleted_at = NOW(), updated_at = NOW() WHERE id = $1`;
    let queryParams = [eventId];
    if (['admin', 'owner'].includes(req.user.role)) {
      query += ` AND organization_id = $2`;
      queryParams.push(req.user.organizationId);
    }
    const result = await db.query(`${query} RETURNING organization_id`, queryParams);
    if (result.rowCount === 0) throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
    req.auditEntityId = eventId;
    req.auditEventId = eventId;
    req.auditOrganizationId = result.rows[0].organization_id;
    req.auditDetails = {
      changed_fields: ['status'],
      next_status: 'archived',
    };
    res.json({ success: true, message: 'Evento archivado' });
  } catch (err) {
    next(err);
  }
};
module.exports = { deleteEvent };
