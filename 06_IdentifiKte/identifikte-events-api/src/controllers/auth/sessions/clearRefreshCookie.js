const { REFRESH_COOKIE_NAME } = require('../../../services/controllerSupport/auth/REFRESH_COOKIE_NAME.js');
const { refreshCookieOptions } = require('../../../config/refreshCookieOptions');
const clearRefreshCookie = (res) => {
  res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions);
};
module.exports = { clearRefreshCookie };
