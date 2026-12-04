const crypto = require('crypto');
const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const { logger } = require('../../../config/logger');
const bcrypt = require('bcryptjs');
const { BCRYPT_ROUNDS } = require('../../../services/controllerSupport/superadmin/BCRYPT_ROUNDS.js');
const { queueAdminWelcomeEmail } = require('../../../services/adminWelcomeEmail');
const createOwner = async (req, res, next) => {
  try {
    const { id: organizationId } = req.params;
    const { fullName, email, password } = req.body;
    const normalizedEmail = email.toLowerCase();
    const token = crypto.randomBytes(32).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const orgCheck = await db.query(`SELECT id FROM organizations WHERE id = $1`, [organizationId]);
    if (orgCheck.rows.length === 0) {
      throw new AppError('Organización no encontrada', 404, 'ORG_NOT_FOUND');
    }

    const existing = await db.query(`SELECT id FROM users WHERE email = $1`, [normalizedEmail]);
    if (existing.rows.length > 0) {
      throw new AppError('Ya existe un usuario con ese email', 409, 'EMAIL_ALREADY_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const result = await db.query(
      `INSERT INTO users (full_name, email, password_hash, role, status, organization_id)
       VALUES ($1, $2, $3, 'owner', 'active', $4)
       RETURNING id, full_name, email, role, status, organization_id, created_at`,
      [fullName.trim(), normalizedEmail, passwordHash, organizationId]
    );

    await db.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, organization_id)
       VALUES ($1, $2, $3, $4)`,
      [result.rows[0].id, tokenHash, expiresAt, organizationId]
    );

    const newOwner = result.rows[0];

    req.auditEntityId = newOwner.id;
    req.auditOrganizationId = organizationId;
    req.auditDetails = {
      email: newOwner.email,
      full_name: newOwner.full_name,
      organization_id: organizationId,
    };

    queueAdminWelcomeEmail(
      {
        user: newOwner,
        token,
      },
      { correlationId: req.correlationId }
    ).catch((err) => {
      logger.error({ err, userId: newOwner.id }, 'Error encolando owner welcome email');
    });

    res.status(201).json({
      success: true,
      data: {
        owner: newOwner,
      },
    });
  } catch (err) {
    next(err);
  }
};
module.exports = { createOwner };
