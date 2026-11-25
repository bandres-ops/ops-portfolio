const { REFRESH_COOKIE_NAME } = require('../../../services/controllerSupport/auth/REFRESH_COOKIE_NAME.js');
const { refreshCookieOptions } = require('../../../config/refreshCookieOptions');
const { REFRESH_TOKEN_TTL_SECONDS } = require('../../../services/refreshSessionStore');
const setRefreshCookie = (res, refreshToken) => {
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...refreshCookieOptions,
    expires: new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000),
    maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
  });
};
module.exports = { setRefreshCookie };
