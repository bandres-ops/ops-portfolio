const { runWithGlobalContext } = require('../../../middleware/tenantContext');
const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const { sha256 } = require('../../controllerSupport/auth/sha256.js');
const { getRequestContext } = require('../../controllerSupport/auth/getRequestContext.js');
const { hashPassword } = require('../../controllerSupport/auth/hashPassword.js');
const { revokeAllSessionsForUser } = require('../../refreshSessionStore');
const { queuePasswordChangedEmail } = require('../../passwordChangedEmail');
const executeConfirmPasswordReset = async (context, { reply, fail }) => {
  try {
    await runWithGlobalContext(
      { actor: { type: 'system_auth' }, reason: 'password-change-transaction' },
      async () => {
        const client = await db.pool.connect();
        try {
          const token = String(context.body?.token || '').trim();
          const newPassword = context.body?.newPassword;

          if (!token || !newPassword) {
            throw new AppError('Token y nueva contrasena son requeridos', 400, 'MISSING_FIELDS');
          }

          const tokenHash = sha256(token);
          const requestContext = getRequestContext(context);

          await client.query('BEGIN');
          try {
            const tokenResult = await client.query(
              `SELECT *
             FROM password_reset_tokens
             WHERE token_hash = $1
             FOR UPDATE`,
              [tokenHash]
            );

            const resetToken = tokenResult.rows[0];
            if (
              !resetToken ||
              resetToken.used_at ||
              new Date(resetToken.expires_at).getTime() <= Date.now()
            ) {
              throw new AppError(
                'El enlace de recuperacion es invalido o expiro',
                400,
                'INVALID_RESET_TOKEN'
              );
            }

            const userResult = await client.query(
              `SELECT *
             FROM users
             WHERE id = $1 AND status = 'active'
             FOR UPDATE`,
              [resetToken.user_id]
            );

            const user = userResult.rows[0];
            if (!user) {
              throw new AppError(
                'El enlace de recuperacion es invalido o expiro',
                400,
                'INVALID_RESET_TOKEN'
              );
            }

            const passwordHash = await hashPassword(newPassword);

            await client.query(
              `UPDATE users
             SET password_hash = $1,
                 token_version = token_version + 1,
                 updated_at = NOW(),
                 email_verified_at = COALESCE(email_verified_at, NOW()),
                 email_verification_token_hash = NULL
             WHERE id = $2`,
              [passwordHash, user.id]
            );

            await revokeAllSessionsForUser(client, user.id, 'password_reset');

            await client.query(
              `UPDATE password_reset_tokens
             SET used_at = NOW(),
                 used_ip = $2,
                 used_user_agent = $3
             WHERE user_id = $1 AND used_at IS NULL`,
              [user.id, requestContext.ipAddress, requestContext.userAgent]
            );

            await queuePasswordChangedEmail({ user }, { client, correlationId: context.correlationId });

            await client.query('COMMIT');

            reply({
              success: true,
              message: 'Contraseña actualizada correctamente. Ya podés iniciar sesión.',
            });
          } catch (err) {
            await client.query('ROLLBACK');
            throw err;
          }
        } finally {
          client.release();
        }
      }
    );
  } catch (err) {
    fail(err);
  }
};
module.exports = { executeConfirmPasswordReset };
