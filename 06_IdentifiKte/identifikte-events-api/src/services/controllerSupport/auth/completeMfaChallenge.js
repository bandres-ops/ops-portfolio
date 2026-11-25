const { AppError } = require('../../../middleware/errorHandler');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../../../config/env');
const db = require('../../../config/database');
const { fetchSessionUserById } = require('./fetchSessionUserById.js');
const { sha256 } = require('./sha256.js');
const { decryptData } = require('../../../utils/crypto');
const { verifySync } = require('otplib');
const { createLoginSession } = require('../../refreshSessionStore');
const { buildSessionUser } = require('./buildSessionUser.js');
const completeMfaChallenge = async (req, isRecovery) => {
  const { challengeToken, code, recoveryCode } = req.body;
  if (!challengeToken || !(isRecovery ? recoveryCode : code)) {
    throw new AppError('Faltan parámetros requeridos', 400, 'MISSING_FIELDS');
  }
  let payload;
  try {
    payload = jwt.verify(challengeToken, JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'identifikte-api',
      audience: 'identifikte-admin',
    });
  } catch {
    throw new AppError('Token de desafío inválido o expirado', 401, 'INVALID_TOKEN');
  }
  if (!payload.mfaChallenge || !payload.userId) {
    throw new AppError('Token de desafío inválido', 401, 'INVALID_TOKEN');
  }

  return db.withGlobalTransaction(
    { actor: { type: 'system_auth' }, reason: isRecovery ? 'mfa-recovery-session' : 'mfa-totp-session' },
    async (client) => {
      // All MFA mutation paths acquire the user lock before recovery-code rows.
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [payload.userId]);
      const user = await fetchSessionUserById(payload.userId, client);
      if (!user || !user.mfa_enabled || (!isRecovery && !user.mfa_secret)) {
        throw new AppError('MFA no está habilitado para este usuario', 400, 'MFA_NOT_ENABLED');
      }

      if (isRecovery) {
        const hashedCode = sha256(recoveryCode.trim());
        const claimed = await client.query(
          `UPDATE user_mfa_recovery_codes SET used = TRUE
           WHERE user_id = $1 AND code_hash = $2 AND used = FALSE RETURNING id`,
          [user.id, hashedCode]
        );
        if (claimed.rows.length === 0) {
          throw new AppError('Código de recuperación inválido o ya utilizado', 401, 'INVALID_RECOVERY_CODE');
        }
      } else {
        const secret = decryptData(user.mfa_secret);
        if (!verifySync({ token: code, secret, epochTolerance: 1 }).valid) {
          throw new AppError('Código incorrecto', 401, 'INVALID_MFA_CODE');
        }
      }

      await client.query('UPDATE users SET last_login = NOW() WHERE id = $1', [user.id]);
      const tokens = await createLoginSession(client, user, req);
      const sessionUser = await buildSessionUser(user, client);
      return {
        tokens,
        sessionUser,
        actor: { id: user.id, role: user.role, organizationId: user.organization_id },
      };
    }
  );
};
module.exports = { completeMfaChallenge };
