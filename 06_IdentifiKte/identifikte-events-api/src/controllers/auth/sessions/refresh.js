const { runWithGlobalContext } = require('../../../middleware/tenantContext');
const {
  getRefreshTokenFromRequest,
} = require('../../../services/controllerSupport/auth/getRefreshTokenFromRequest.js');
const { AppError } = require('../../../middleware/errorHandler');
const jwt = require('jsonwebtoken');
const { JWT_REFRESH_SECRET } = require('../../../config/env');
const { fetchSessionUserById } = require('../../../services/controllerSupport/auth/fetchSessionUserById.js');
const { refreshSession } = require('../../../services/refreshSessionStore');
const { setRefreshCookie } = require('./setRefreshCookie.js');
const { buildSessionUser } = require('../../../services/controllerSupport/auth/buildSessionUser.js');
const refresh = async (req, res, next) => {
  runWithGlobalContext({ actor: { type: 'system_auth' }, reason: 'refresh-session-lookup' }, async () => {
    try {
      const refreshToken = getRefreshTokenFromRequest(req);
      if (!refreshToken) throw new AppError('Refresh token requerido', 400, 'MISSING_TOKEN');

      let decoded;
      try {
        decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET, {
          algorithms: ['HS256'],
          issuer: 'identifikte-api',
          audience: 'identifikte-admin',
        });
      } catch {
        throw new AppError('Refresh token invalido o expirado', 401, 'INVALID_REFRESH_TOKEN');
      }

      const user = await fetchSessionUserById(decoded.id);
      if (!user) throw new AppError('Usuario no encontrado', 401, 'USER_NOT_FOUND');

      const tokens = await refreshSession({ user, refreshToken, decoded, req });
      const isMobile = req.headers['x-client-type'] === 'mobile';
      setRefreshCookie(res, tokens.refreshToken);

      res.json({
        success: true,
        data: {
          accessToken: tokens.accessToken,
          user: await buildSessionUser(user),
          expiresIn: tokens.expiresIn,
          refreshExpiresIn: tokens.refreshExpiresIn,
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
module.exports = { refresh };
