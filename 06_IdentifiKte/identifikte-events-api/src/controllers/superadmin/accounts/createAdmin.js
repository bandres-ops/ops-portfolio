const crypto = require('crypto');
const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const bcrypt = require('bcryptjs');
const { BCRYPT_ROUNDS } = require('../../../services/controllerSupport/superadmin/BCRYPT_ROUNDS.js');
const { queueAdminWelcomeEmail } = require('../../../services/adminWelcomeEmail');
const { logger } = require('../../../config/logger');
const createAdmin = async (req, res, next) => {
  try {
    const { fullName, email, password, organizationId, role = 'admin' } = req.body;
    const normalizedEmail = email.toLowerCase();
    const token = crypto.randomBytes(32).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const existing = await db.query(`SELECT id FROM users WHERE email = $1`, [normalizedEmail]);
    if (existing.rows.length > 0) {
      throw new AppError('Ya existe un usuario con ese email', 409, 'EMAIL_ALREADY_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const result = await db.query(
      `INSERT INTO users (full_name, email, password_hash, role, status, organization_id)
       VALUES ($1, $2, $3, $4, 'active', $5)
       RETURNING id, full_name, email, role, status, created_at`,
      [fullName.trim(), normalizedEmail, passwordHash, role, organizationId]
    );

    await db.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, organization_id)
       VALUES ($1, $2, $3, $4)`,
      [result.rows[0].id, tokenHash, expiresAt, organizationId]
    );

    const newAdmin = result.rows[0];

    req.auditEntityId = newAdmin.id;
    req.auditOrganizationId = organizationId;
    req.auditDetails = { email: newAdmin.email, full_name: newAdmin.full_name };

    // Encolar email de bienvenida (no bloquea la respuesta)
    queueAdminWelcomeEmail({ user: newAdmin, token }, { correlationId: req.correlationId }).catch((err) => {
      logger.error({ err, userId: newAdmin.id }, 'Error encolando admin welcome email');
    });

    res.status(201).json({
      success: true,
      data: {
        admin: {
          id: newAdmin.id,
          name: newAdmin.full_name,
          email: newAdmin.email,
          role: newAdmin.role,
          status: newAdmin.status,
          createdAt: newAdmin.created_at,
        },
      },
    });
  } catch (err) {
    next(err);
  }
};
module.exports = { createAdmin };
