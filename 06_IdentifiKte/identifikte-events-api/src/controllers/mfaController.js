const { generateSecret, generateURI, verifySync } = require('otplib');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { encryptData, decryptData } = require('../utils/crypto');
const { JWT_SECRET } = require('../config/env');

const getAuthenticatedUserId = (req) => {
  const userId = req.user?.id;
  if (!userId) {
    throw new AppError('Usuario no autenticado', 401, 'UNAUTHENTICATED');
  }
  return userId;
};

const setupMfa = async (req, res, next) => {
  try {
    const userId = getAuthenticatedUserId(req);
    
    // Check if user already has MFA enabled
    const userResult = await db.query(`SELECT email, mfa_enabled FROM users WHERE id = $1`, [userId]);
    const user = userResult.rows[0];
    
    if (!user) throw new AppError('Usuario no encontrado', 404, 'NOT_FOUND');
    if (user.mfa_enabled) throw new AppError('MFA ya está habilitado', 400, 'MFA_ALREADY_ENABLED');

    const secret = generateSecret();
    const otpauthUrl = generateURI({
      issuer: 'Identifikte',
      label: user.email,
      secret,
    });

    const setupToken = jwt.sign({ tempSecret: secret, userId }, JWT_SECRET, { expiresIn: '15m' });

    res.json({
      success: true,
      data: {
        setupToken,
        secret, // We send the secret so the frontend can display it or generate the QR
        otpauthUrl
      }
    });
  } catch (err) {
    next(err);
  }
};

const enableMfa = async (req, res, next) => {
  try {
    const userId = getAuthenticatedUserId(req);
    const { setupToken, code } = req.body;

    if (!setupToken || !code) {
      throw new AppError('Faltan parámetros', 400, 'MISSING_FIELDS');
    }

    let payload;
    try {
      payload = jwt.verify(setupToken, JWT_SECRET, { algorithms: ['HS256'] });
    } catch (err) {
      throw new AppError('Token de setup inválido o expirado', 400, 'INVALID_TOKEN');
    }

    if (payload.userId !== userId || !payload.tempSecret) {
      throw new AppError('Token de setup inválido', 400, 'INVALID_TOKEN');
    }

    const isValid = verifySync({
      token: code,
      secret: payload.tempSecret,
      epochTolerance: 1,
    }).valid;
    if (!isValid) {
      throw new AppError('Código incorrecto', 400, 'INVALID_MFA_CODE');
    }

    // Encrypt the secret
    const encryptedSecret = encryptData(payload.tempSecret);

    // Generate 10 recovery codes
    const plainCodes = Array.from({ length: 10 }, () => crypto.randomBytes(16).toString('base64url'));
    const hashedCodes = plainCodes.map(c => crypto.createHash('sha256').update(c).digest('hex'));

    await db.withTransaction(async (client) => {
      // Serialize confirmation with disable/recovery and reject a second setup.
      const result = await client.query(
        "SELECT id, mfa_enabled FROM users WHERE id = $1 AND status = 'active' FOR UPDATE",
        [userId]
      );
      const user = result.rows[0];
      if (!user) throw new AppError('Usuario no encontrado', 404, 'NOT_FOUND');
      if (user.mfa_enabled) throw new AppError('MFA ya está habilitado', 400, 'MFA_ALREADY_ENABLED');

      await client.query(
        'UPDATE users SET mfa_enabled = TRUE, mfa_secret = $1 WHERE id = $2',
        [encryptedSecret, userId]
      );
      // Replace any stale recovery set in the same transaction as the secret.
      await client.query('DELETE FROM user_mfa_recovery_codes WHERE user_id = $1', [userId]);
      for (const hash of hashedCodes) {
        await client.query(
          'INSERT INTO user_mfa_recovery_codes (user_id, code_hash) VALUES ($1, $2)',
          [userId, hash]
        );
      }
    });

    // Nothing is published until withTransaction has committed.
    res.json({ success: true, data: { recoveryCodes: plainCodes } });
  } catch (err) {
    next(err);
  }
};

const disableMfa = async (req, res, next) => {
  try {
    const userId = getAuthenticatedUserId(req);
    const { password, code } = req.body;

    if (!password || !code) {
      throw new AppError('Contraseña y código son requeridos', 400, 'MISSING_FIELDS');
    }

    const { verifyPassword } = require('./authController');
    await db.withTransaction(async (client) => {
      // Validate factors against the locked state, not a pre-transaction snapshot.
      const result = await client.query(
        "SELECT password_hash, mfa_enabled, mfa_secret FROM users WHERE id = $1 AND status = 'active' FOR UPDATE",
        [userId]
      );
      const user = result.rows[0];
      if (!user || !user.mfa_enabled) {
        throw new AppError('MFA no está habilitado', 400, 'MFA_NOT_ENABLED');
      }

      const passwordCheck = await verifyPassword(password, user.password_hash);
      if (!passwordCheck.valid) {
        throw new AppError('Contraseña incorrecta', 401, 'INVALID_CREDENTIALS');
      }
      const secret = decryptData(user.mfa_secret);
      if (!verifySync({ token: code, secret, epochTolerance: 1 }).valid) {
        throw new AppError('Código incorrecto', 401, 'INVALID_MFA_CODE');
      }

      await client.query('UPDATE users SET mfa_enabled = FALSE, mfa_secret = NULL WHERE id = $1', [userId]);
      await client.query('DELETE FROM user_mfa_recovery_codes WHERE user_id = $1', [userId]);
    });

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  setupMfa,
  enableMfa,
  disableMfa
};
