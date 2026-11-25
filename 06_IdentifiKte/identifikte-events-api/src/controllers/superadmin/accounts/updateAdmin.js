const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const bcrypt = require('bcryptjs');
const { BCRYPT_ROUNDS } = require('../../../services/controllerSupport/superadmin/BCRYPT_ROUNDS.js');
const updateAdmin = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { fullName, email, password } = req.body;

    const existing = await db.query(
      `SELECT id, email, organization_id FROM users WHERE id = $1 AND role IN ('admin', 'owner')`,
      [id]
    );
    if (existing.rows.length === 0) {
      throw new AppError('Administrador no encontrado', 404, 'ADMIN_NOT_FOUND');
    }

    if (email) {
      const normalizedEmail = email.toLowerCase();
      const emailConflict = await db.query(`SELECT id FROM users WHERE email = $1 AND id != $2`, [
        normalizedEmail,
        id,
      ]);
      if (emailConflict.rows.length > 0) {
        throw new AppError('Ya existe un usuario con ese email', 409, 'EMAIL_ALREADY_EXISTS');
      }
    }

    let passwordHash = null;
    if (password) {
      passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    }

    const result = await db.query(
      `UPDATE users SET
         full_name     = COALESCE($1, full_name),
         email         = COALESCE($2, email),
         password_hash = COALESCE($3, password_hash),
         updated_at    = NOW()
       WHERE id = $4
       RETURNING id, full_name, email, role, status, created_at, updated_at`,
      [fullName?.trim() ?? null, email?.toLowerCase() ?? null, passwordHash, id]
    );

    const updated = result.rows[0];
    req.auditEntityId = updated.id;
    req.auditOrganizationId = existing.rows[0].organization_id;
    req.auditDetails = { changed_fields: Object.keys(req.body) };

    res.json({
      success: true,
      data: {
        admin: {
          id: updated.id,
          name: updated.full_name,
          email: updated.email,
          role: updated.role,
          status: updated.status,
          createdAt: updated.created_at,
          updatedAt: updated.updated_at,
        },
      },
    });
  } catch (err) {
    next(err);
  }
};
module.exports = { updateAdmin };
