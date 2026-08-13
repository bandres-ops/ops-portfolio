const DEFAULT_DEV_SAMESITE = 'lax';

const getRefreshCookieOptions = () => {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const isDevelopment = nodeEnv === 'development';
  const authCookieSecure = process.env.AUTH_COOKIE_SECURE;
  const authCookieSameSite = process.env.AUTH_COOKIE_SAMESITE;

  const secure = (() => {
    if (!authCookieSecure) {
      return !isDevelopment;
    }

    if (isDevelopment) {
      return authCookieSecure === 'true';
    }

    return authCookieSecure === 'true';
  })();

  const sameSite = authCookieSameSite || (isDevelopment ? DEFAULT_DEV_SAMESITE : 'none');

  return {
    httpOnly: true,
    secure,
    sameSite,
  };
};

const baseOptions = getRefreshCookieOptions();

module.exports = { 
  refreshCookieOptions: { ...baseOptions, path: '/api/auth' },
  attendeeRefreshCookieOptions: { ...baseOptions, path: '/api/attendee/auth' }
};
