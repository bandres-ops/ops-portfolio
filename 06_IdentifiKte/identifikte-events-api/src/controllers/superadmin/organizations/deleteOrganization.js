const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const deleteOrganization = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Soft delete organization
    const result = await db.query(
      'UPDATE organizations SET deleted_at = NOW(), status = $1, updated_at = NOW() WHERE id = $2 AND deleted_at IS NULL RETURNING *',
      ['deleted', id]
    );

    if (result.rows.length === 0) {
      throw new AppError('Organización no encontrada', 404);
    }

    req.auditOrganizationId = id;
    req.auditEntityId = id;

    res.json({ success: true, message: 'Organización eliminada (soft-delete)' });
  } catch (error) {
    next(error);
  }
};
module.exports = { deleteOrganization };
