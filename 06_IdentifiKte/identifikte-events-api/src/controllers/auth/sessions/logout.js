const { extractBearerToken } = require('../../../services/controllerSupport/auth/extractBearerToken.js');
const {
  getRefreshTokenFromRequest,
} = require('../../../services/controllerSupport/auth/getRefreshTokenFromRequest.js');
const { clearRefreshCookie } = require('./clearRefreshCookie.js');
const { logoutSession } = require('../../../services/refreshSessionStore');
const logout = async (req, res, next) => {
  const accessToken = extractBearerToken(req.headers.authorization);
  const refreshToken = getRefreshTokenFromRequest(req);
  req.auditActor = {
    id: req.user?.id,
    role: req.user?.role,
    organizationId: req.user?.organizationId,
  };

  // Logout is idempotent and must clear the browser credential even when the
  // durable revocation path has nothing to revoke or returns an error.
  if (!accessToken && !refreshToken) {
    clearRefreshCookie(res);
    return res.json({ success: true, message: 'Sesion cerrada' });
  }

  try {
    const result = await logoutSession({ accessToken, refreshToken, req });
    clearRefreshCookie(res);
    res.json({ success: true, message: result.message });
  } catch (err) {
    // A failed revocation must never leave the old HttpOnly cookie in the
    // browser. The error is still propagated so the caller can distinguish a
    // server-side failure from a successful revocation.
    clearRefreshCookie(res);
    next(err);
  }
};
module.exports = { logout };
