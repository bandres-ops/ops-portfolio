const { runWithGlobalContext } = require('../../../middleware/tenantContext');
const db = require('../../../config/database');
const { getRequestContext } = require('../../../services/controllerSupport/auth/getRequestContext.js');
const {
  fetchActiveUserByEmail,
} = require('../../../services/controllerSupport/auth/fetchActiveUserByEmail.js');
const crypto = require('crypto');
const { sha256 } = require('../../../services/controllerSupport/auth/sha256.js');
const {
  PASSWORD_RESET_TOKEN_TTL_MS,
} = require('../../../services/controllerSupport/auth/PASSWORD_RESET_TOKEN_TTL_MS.js');
const { queuePasswordResetEmail } = require('../../../services/passwordResetEmail');
const requestPasswordReset = async (req, res, next) => {
  try {
    await runWithGlobalContext(
      { actor: { type: 'system_auth' }, reason: 'password-reset-transaction' },
      async () => {
        const client = await db.pool.connect();
        try {
          const email = String(req.body?.email || '')
            .trim()
            .toLowerCase();
          const requestContext = getRequestContext(req);

          if (email) {
            const user = await fetchActiveUserByEmail(email);
            if (user) {
              const token = crypto.randomBytes(32).toString('base64url');
              const tokenHash = sha256(token);
              const expiresAt = new Date(Date.now() + PASSWORD_RESET_TOKEN_TTL_MS);

              await client.query('BEGIN');
              try {
                await client.query(
                  `DELETE FROM password_reset_tokens
                 WHERE user_id = $1 AND used_at IS NULL`,
                  [user.id]
                );

                await client.query(
                  `INSERT INTO password_reset_tokens (
                  user_id,
                  token_hash,
                  expires_at,
                  requested_ip,
                  requested_user_agent,
                  organization_id
                )
                VALUES ($1, $2, $3, $4, $5, $6)`,
                  [
                    user.id,
                    tokenHash,
                    expiresAt,
                    requestContext.ipAddress,
                    requestContext.userAgent,
                    user.organization_id || '00000000-0000-0000-0000-000000000001',
                  ]
                );

                await queuePasswordResetEmail({ user, token }, { client, correlationId: req.correlationId });
                await client.query('COMMIT');
              } catch (err) {
                await client.query('ROLLBACK');
                throw err;
              }
            }
          }

          res.json({
            success: true,
            message:
              'Si el email existe en nuestro sistema, vas a recibir un enlace para restablecer la contraseña.',
          });
        } finally {
          client.release();
        }
      }
    );
  } catch (err) {
    next(err);
  }
};
module.exports = { requestPasswordReset };
