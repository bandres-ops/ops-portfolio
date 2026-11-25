const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const toggleAdminStatus = async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await db.query(
      `SELECT id, status, organization_id FROM users WHERE id = $1 AND role IN ('admin', 'owner')`,
      [id]
    );
    if (existing.rows.length === 0) {
      throw new AppError('Administrador no encontrado', 404, 'ADMIN_NOT_FOUND');
    }

    const current = existing.rows[0];
    const nextStatus = current.status === 'active' ? 'inactive' : 'active';

    const result = await db.query(
      `UPDATE users SET status = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, full_name, email, role, status, updated_at`,
      [nextStatus, id]
    );

    const updated = result.rows[0];
    req.auditEntityId = updated.id;
    req.auditOrganizationId = current.organization_id;
    req.auditDetails = { previous_status: current.status, next_status: nextStatus };

    res.json({
      success: true,
      data: {
        admin: {
          id: updated.id,
          name: updated.full_name,
          email: updated.email,
          role: updated.role,
          status: updated.status,
          updatedAt: updated.updated_at,
        },
      },
    });
  } catch (err) {
    next(err);
  }
};
module.exports = { toggleAdminStatus };
