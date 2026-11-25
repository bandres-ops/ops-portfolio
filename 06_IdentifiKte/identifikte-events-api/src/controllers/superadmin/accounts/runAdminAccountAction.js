const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { BCRYPT_ROUNDS } = require('../../../services/controllerSupport/superadmin/BCRYPT_ROUNDS.js');
const { revokeAllSessionsForUser } = require('../../../services/refreshSessionStore');
const { queueAdminWelcomeEmail } = require('../../../services/adminWelcomeEmail');
const { queuePasswordResetEmail } = require('../../../services/passwordResetEmail');
const runAdminAccountAction = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { action } = req.body;
    let emailJob = null;

    const result = await db.withTransaction(async (client) => {
      const targetResult = await client.query(
        `SELECT id, full_name, email, role, status, organization_id
         FROM users WHERE id = $1 AND role IN ('admin', 'owner') FOR UPDATE`,
        [id]
      );
      if (!targetResult.rows.length) {
        throw new AppError('Administrador no encontrado', 404, 'ADMIN_NOT_FOUND');
      }
      const target = targetResult.rows[0];

      if (action === 'resend_invitation') {
        const token = crypto.randomBytes(32).toString('base64url');
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        await client.query('DELETE FROM password_reset_tokens WHERE user_id = $1 AND used_at IS NULL', [id]);
        await client.query(
          `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, organization_id)
           VALUES ($1, $2, NOW() + INTERVAL '7 days', $3)`,
          [id, tokenHash, target.organization_id]
        );
        emailJob = { type: 'welcome', user: target, token };
      } else if (action === 'force_password_change') {
        const token = crypto.randomBytes(32).toString('base64url');
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        const lockedPassword = await bcrypt.hash(crypto.randomBytes(48).toString('base64url'), BCRYPT_ROUNDS);
        await client.query(
          `UPDATE users SET password_hash = $1, token_version = token_version + 1, updated_at = NOW() WHERE id = $2`,
          [lockedPassword, id]
        );
        await revokeAllSessionsForUser(client, id, 'manual_revocation');
        await client.query('DELETE FROM password_reset_tokens WHERE user_id = $1 AND used_at IS NULL', [id]);
        await client.query(
          `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, organization_id)
           VALUES ($1, $2, NOW() + INTERVAL '30 minutes', $3)`,
          [id, tokenHash, target.organization_id]
        );
        emailJob = { type: 'password', user: target, token };
      } else if (action === 'suspend') {
        await client.query(
          `UPDATE users SET status = 'suspended', token_version = token_version + 1, updated_at = NOW() WHERE id = $1`,
          [id]
        );
        await revokeAllSessionsForUser(client, id, 'manual_revocation');
      } else if (action === 'reactivate') {
        await client.query(`UPDATE users SET status = 'active', updated_at = NOW() WHERE id = $1`, [id]);
      } else if (action === 'revoke_sessions') {
        await client.query(
          `UPDATE users SET token_version = token_version + 1, updated_at = NOW() WHERE id = $1`,
          [id]
        );
        await revokeAllSessionsForUser(client, id, 'manual_revocation');
      }

      return { target, action };
    });

    if (emailJob?.type === 'welcome') {
      await queueAdminWelcomeEmail(
        { user: emailJob.user, token: emailJob.token },
        { correlationId: req.correlationId }
      );
    } else if (emailJob?.type === 'password') {
      await queuePasswordResetEmail(
        { user: emailJob.user, token: emailJob.token },
        { correlationId: req.correlationId }
      );
    }

    req.auditEntityId = id;
    req.auditOrganizationId = result.target.organization_id;
    req.auditDetails = { account_action: action, target_email: result.target.email };
    const messages = {
      resend_invitation: 'Invitación reenviada',
      force_password_change: 'Cambio de contraseña solicitado y sesiones revocadas',
      suspend: 'Cuenta suspendida y sesiones revocadas',
      reactivate: 'Cuenta reactivada',
      revoke_sessions: 'Sesiones revocadas',
    };
    res.json({ success: true, message: messages[action] });
  } catch (err) {
    next(err);
  }
};
module.exports = { runAdminAccountAction };
