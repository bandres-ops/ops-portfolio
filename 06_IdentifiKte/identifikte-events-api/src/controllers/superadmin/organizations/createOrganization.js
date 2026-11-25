const crypto = require('crypto');
const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const bcrypt = require('bcryptjs');
const { BCRYPT_ROUNDS } = require('../../../services/controllerSupport/superadmin/BCRYPT_ROUNDS.js');
const createOrganization = async (req, res, next) => {
  try {
    const { name, planId, ownerFullName, ownerEmail, ownerPassword, currency = 'ARS' } = req.body;
    const normalizedEmail = ownerEmail.toLowerCase();
    const verificationToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(verificationToken).digest('hex');
    const existing = await db.query(`SELECT id FROM users WHERE email = $1`, [normalizedEmail]);
    if (existing.rows.length > 0) {
      throw new AppError('Ya existe un usuario con ese email', 409, 'EMAIL_ALREADY_EXISTS');
    }

    // Start a transaction since we are inserting into multiple tables
    const client = await db.pool.connect();
    let newOrg;
    let newOwner;

    try {
      await client.query('BEGIN');

      const result = await client.query(
        `INSERT INTO organizations (name, active_plan_id, currency)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [name.trim(), planId, currency]
      );

      newOrg = result.rows[0];

      if (planId) {
        await client.query(
          `INSERT INTO subscriptions (organization_id, plan_id, status, current_period_start, current_period_end)
           VALUES ($1, $2, 'active', NOW(), NOW() + INTERVAL '1 month')`,
          [newOrg.id, planId]
        );
      }

      const passwordHash = await bcrypt.hash(ownerPassword, BCRYPT_ROUNDS);
      const ownerResult = await client.query(
        `INSERT INTO users (full_name, email, password_hash, role, status, organization_id, email_verification_token_hash, email_verification_expires_at)
         VALUES ($1, $2, $3, 'owner', 'active', $4, $5, NOW() + INTERVAL '24 hours')
         RETURNING id, full_name, email, role, status, organization_id, created_at`,
        [ownerFullName, normalizedEmail, passwordHash, newOrg.id, tokenHash]
      );
      newOwner = ownerResult.rows[0];

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    req.auditEntityId = newOrg.id;
    req.auditOrganizationId = newOrg.id;
    req.auditDetails = { name: newOrg.name };

    res.status(201).json({
      success: true,
      data: {
        organization: newOrg,
        owner: newOwner,
      },
    });
  } catch (err) {
    next(err);
  }
};
module.exports = { createOrganization };
