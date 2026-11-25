const { AppError } = require('../../../middleware/errorHandler');
const db = require('../../../config/database');
const { verifyPassword } = require('../../controllerSupport/auth/verifyPassword.js');
const { decryptData } = require('../../../utils/crypto');
const { verifySync } = require('otplib');
const crypto = require('crypto');
const { sha256 } = require('../../controllerSupport/auth/sha256.js');
const { queueEmailVerificationEmail } = require('../../emailVerificationEmail');
const { queueEmailChangeNotification } = require('../../emailChangeEmail');
const executeUpdateProfileEmail = async (context, { reply, fail }) => {
  try {
    const userId = context.user.id;
    let { email, password, mfaCode } = context.body;
    if (!email) throw new AppError('Email requerido', 400);
    email = email.trim().toLowerCase();
    if (!password)
      throw new AppError('Ingresá tu contraseña para cambiar el correo', 400, 'PASSWORD_REQUIRED');

    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      const userResult = await client.query(
        `SELECT id, full_name, email, password_hash, mfa_enabled, mfa_secret, organization_id
         FROM users WHERE id = $1 AND status = 'active' FOR UPDATE`,
        [userId]
      );
      const user = userResult.rows[0];
      if (!user) throw new AppError('Usuario no encontrado', 404);
      if (email === user.email.toLowerCase())
        throw new AppError('El nuevo correo debe ser diferente al actual', 400, 'EMAIL_UNCHANGED');

      const passwordCheck = await verifyPassword(password, user.password_hash);
      if (passwordCheck.needsPasswordReset) {
        throw new AppError(
          'Por seguridad, restablecé tu contraseña antes de cambiar el correo',
          403,
          'PASSWORD_RESET_REQUIRED'
        );
      }
      if (!passwordCheck.valid) throw new AppError('Contraseña incorrecta', 401, 'INVALID_CREDENTIALS');

      if (user.mfa_enabled) {
        if (!mfaCode)
          throw new AppError('Ingresá el código de tu aplicación autenticadora', 400, 'MFA_CODE_REQUIRED');
        const secret = decryptData(user.mfa_secret);
        if (!verifySync({ token: mfaCode, secret, epochTolerance: 1 }).valid) {
          throw new AppError('Código de autenticación incorrecto', 401, 'INVALID_MFA_CODE');
        }
      }

      const conflict = await client.query(
        `SELECT id FROM users WHERE (email = $1 OR pending_email = $1) AND id != $2`,
        [email, userId]
      );
      if (conflict.rows.length > 0) throw new AppError('El correo ya está en uso', 409, 'EMAIL_IN_USE');

      const verificationToken = crypto.randomBytes(32).toString('base64url');
      const cancellationToken = crypto.randomBytes(32).toString('base64url');
      await client.query(
        `UPDATE users
         SET pending_email = $1,
             email_verification_token_hash = $2,
             email_verification_expires_at = NOW() + INTERVAL '24 hours',
             email_change_cancel_token_hash = $3,
             email_change_cancel_expires_at = NOW() + INTERVAL '24 hours',
             email_change_requested_at = NOW()
         WHERE id = $4`,
        [email, sha256(verificationToken), sha256(cancellationToken), userId]
      );

      const baseUrl = String(require('../../../config/env').ADMIN_FRONTEND_URL || '').replace(/\/$/, '');
      await queueEmailVerificationEmail(
        {
          to: email,
          fullName: user.full_name,
          verifyUrl: `${baseUrl}/verify-email?token=${encodeURIComponent(verificationToken)}`,
          organizationId: user.organization_id,
        },
        { client, correlationId: context.correlationId }
      );
      await queueEmailChangeNotification(
        {
          to: user.email,
          kind: 'requested',
          fullName: user.full_name,
          newEmail: email,
          cancelUrl: `${baseUrl}/cancel-email-change?token=${encodeURIComponent(cancellationToken)}`,
          organizationId: user.organization_id,
        },
        { client, correlationId: context.correlationId }
      );
      await client.query('COMMIT');
      context.auditActor = { id: user.id, role: user.role, organizationId: user.organization_id };
      context.auditEntityId = userId;
      context.auditDetails = { new_email_domain: email.split('@')[1] || null };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    reply({
      success: true,
      message: 'Enviamos una confirmación a tu nuevo correo y una alerta a tu dirección actual.',
    });
  } catch (err) {
    fail(err);
  }
};
module.exports = { executeUpdateProfileEmail };
