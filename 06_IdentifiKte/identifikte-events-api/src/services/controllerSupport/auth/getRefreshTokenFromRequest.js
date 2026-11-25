const { parseCookies } = require('./parseCookies.js');
const { REFRESH_COOKIE_NAME } = require('./REFRESH_COOKIE_NAME.js');
const getRefreshTokenFromRequest = (req) => {
  if (req.headers['x-client-type'] === 'mobile' && req.headers['x-refresh-token']) {
    return req.headers['x-refresh-token'];
  }
  const cookies = parseCookies(req.headers?.cookie || '');
  // Refresh token must come exclusively from the HttpOnly cookie.
  // Accepting it from req.body would defeat the cookie's XSS protection.
  return cookies[REFRESH_COOKIE_NAME] || null;
};
module.exports = { getRefreshTokenFromRequest };
