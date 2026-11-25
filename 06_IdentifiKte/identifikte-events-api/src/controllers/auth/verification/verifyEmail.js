const { AppError } = require('../../../middleware/errorHandler');
const { sha256 } = require('../../../services/controllerSupport/auth/sha256.js');
const db = require('../../../config/database');
const { revokeAllSessionsForUser } = require('../../../services/refreshSessionStore');
const { queueEmailChangeNotification } = require('../../../services/emailChangeEmail');
const verifyEmail = async (req, res, next) => {
  try {
    const token = String(req.body?.token || '').trim();
    if (!token) throw new AppError('Token inválido', 400, 'INVALID_TOKEN');
    const tokenHash = sha256(token);

    await db.withGlobalTransaction(
      { actor: { type: 'system_auth' }, reason: 'verify-email-token' },
      async (client) => {
        const userResult = await client.query(
          `SELECT id, full_name, email, pending_email, organization_id, role
           FROM users
           WHERE email_verification_token_hash = $1
             AND email_verification_expires_at > NOW()
             AND status = 'active'
           FOR UPDATE`,
          [tokenHash]
        );
        const user = userResult.rows[0];
        if (!user) throw new AppError('El enlace es inválido o ha expirado', 400, 'INVALID_TOKEN');

        let verifiedEmail = null;
        if (user.pending_email) {
          const conflict = await client.query(
            'SELECT id FROM users WHERE email = $1 AND id != $2 FOR UPDATE',
            [user.pending_email, user.id]
          );
          if (conflict.rows.length > 0) {
            throw new AppError('El nuevo correo ya está en uso', 409, 'EMAIL_IN_USE');
          }

          verifiedEmail = user.pending_email;
          await client.query(
            `UPDATE users
             SET email = $1,
                 pending_email = NULL,
                 email_verified_at = NOW(),
                 email_verification_token_hash = NULL,
                 email_verification_expires_at = NULL,
                 email_change_cancel_token_hash = NULL,
                 email_change_cancel_expires_at = NULL,
                 email_change_requested_at = NULL,
                 token_version = token_version + 1
             WHERE id = $2 AND email_verification_token_hash = $3`,
            [verifiedEmail, user.id, tokenHash]
          );
          await revokeAllSessionsForUser(client, user.id, 'email_change');
          await queueEmailChangeNotification(
            {
              to: user.email,
              kind: 'completed',
              fullName: user.full_name,
              newEmail: verifiedEmail,
              organizationId: user.organization_id,
            },
            { client, correlationId: req.correlationId }
          );
          await queueEmailChangeNotification(
            {
              to: verifiedEmail,
              kind: 'completed',
              fullName: user.full_name,
              newEmail: verifiedEmail,
              organizationId: user.organization_id,
            },
            { client, correlationId: req.correlationId }
          );
        } else {
          await client.query(
            `UPDATE users
             SET email_verified_at = NOW(),
                 email_verification_token_hash = NULL,
                 email_verification_expires_at = NULL
             WHERE id = $1 AND email_verification_token_hash = $2`,
            [user.id, tokenHash]
          );
        }

        req.auditActor = { id: user.id, role: user.role, organizationId: user.organization_id };
        req.auditEntityId = user.id;
        req.auditDetails = { email_change_completed: Boolean(verifiedEmail) };
        return verifiedEmail;
      }
    );

    res.json({ success: true, message: 'Correo verificado exitosamente' });
  } catch (err) {
    next(err);
  }
};
module.exports = { verifyEmail };
