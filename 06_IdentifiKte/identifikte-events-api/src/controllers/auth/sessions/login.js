const { runWithGlobalContext } = require('../../../middleware/tenantContext');
const { AppError } = require('../../../middleware/errorHandler');
const {
  fetchSessionUserByEmail,
} = require('../../../services/controllerSupport/auth/fetchSessionUserByEmail.js');
const { verifyPassword } = require('../../../services/controllerSupport/auth/verifyPassword.js');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../../../config/env');
const db = require('../../../config/database');
const { loginSession } = require('../../../services/refreshSessionStore');
const { setRefreshCookie } = require('./setRefreshCookie.js');
const { buildSessionUser } = require('../../../services/controllerSupport/auth/buildSessionUser.js');
const login = async (req, res, next) => {
  runWithGlobalContext({ actor: { type: 'system_auth' }, reason: 'password-login-lookup' }, async () => {
    try {
      let { email, password } = req.body;
      if (email) email = email.trim();

      if (!email || !password) {
        throw new AppError('Email y contrasena son requeridos', 400, 'MISSING_FIELDS');
      }

      // Buscar usuario
      const user = await fetchSessionUserByEmail(email);
      if (!user) {
        throw new AppError('Email o contrasena incorrecta', 401, 'INVALID_CREDENTIALS');
      }

      const passwordCheck = await verifyPassword(password, user.password_hash);
      if (passwordCheck.needsPasswordReset) {
        throw new AppError(
          'Por seguridad, necesitás restablecer tu contraseña antes de iniciar sesión.',
          403,
          'PASSWORD_RESET_REQUIRED'
        );
      }
      if (!passwordCheck.valid) {
        throw new AppError('Email o contrasena incorrecta', 401, 'INVALID_CREDENTIALS');
      }

      if (!user.email_verified_at) {
        throw new AppError('Debes verificar tu correo para iniciar sesión', 403, 'EMAIL_NOT_VERIFIED');
      }

      // Si tiene MFA habilitado, devolvemos un token de desafío (Challenge) y NO la sesión
      if (user.mfa_enabled) {
        const challengeToken = jwt.sign({ userId: user.id, mfaChallenge: true }, JWT_SECRET, {
          expiresIn: '5m',
          issuer: 'identifikte-api',
          audience: 'identifikte-admin',
        });
        return res.json({
          success: true,
          data: { mfaRequired: true, challengeToken },
        });
      }

      // Update last login
      await db.query(`UPDATE users SET last_login = NOW() WHERE id = $1`, [user.id]);

      req.auditActor = {
        id: user.id,
        role: user.role,
        organizationId: user.organization_id,
      };

      const tokens = await loginSession(user, req);
      const isMobile = req.headers['x-client-type'] === 'mobile';
      setRefreshCookie(res, tokens.refreshToken);

      res.json({
        success: true,
        data: {
          user: await buildSessionUser(user),
          accessToken: tokens.accessToken,
          tokens: {
            accessToken: tokens.accessToken,
            ...(isMobile && { refreshToken: tokens.refreshToken }),
          },
        },
      });
    } catch (err) {
      next(err);
    }
  });
};
module.exports = { login };
