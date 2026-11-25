const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const toggleOrganizationStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const org = await db.query('SELECT * FROM organizations WHERE id = $1 AND deleted_at IS NULL', [id]);
    if (org.rows.length === 0) {
      throw new AppError('Organización no encontrada', 404);
    }

    const newStatus = org.rows[0].status === 'active' ? 'suspended' : 'active';

    const result = await db.query(
      'UPDATE organizations SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [newStatus, id]
    );
    req.auditOrganizationId = id;
    req.auditEntityId = id;
    req.auditDetails = { previous_status: org.rows[0].status, next_status: newStatus };

    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    next(error);
  }
};
module.exports = { toggleOrganizationStatus };
