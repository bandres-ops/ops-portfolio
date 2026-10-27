const { ALLOWED_ORIGINS, MARKETING_ALLOWED_ORIGINS } = require('../config/env');
const { AppError } = require('./errorHandler');

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const COOKIE_AUTH_NAMES = new Set([
  'identifikte_refresh_token',
  'identifikte_attendee_refresh_token',
]);

const parseCookieNames = (cookieHeader = '') => new Set(
  String(cookieHeader)
    .split(';')
    .map((part) => part.trim().split('=')[0])
    .filter(Boolean)
);

const hasBearerAuthorization = (req) => /^Bearer\s+\S+$/i.test(req.headers.authorization || '');
const isMobileRefreshRequest = (req) => Boolean(req.headers['x-refresh-token']);

const getReferencedOrigin = (req) => {
  if (req.headers.origin) return req.headers.origin;

  const referer = req.headers.referer || req.headers.referrer;
  if (!referer) return null;

  try {
    return new URL(referer).origin;
  } catch {
    return '__invalid__';
  }
};

const isAllowedOrigin = (origin) => typeof origin === 'string' && ALLOWED_ORIGINS.includes(origin);

const isCookieAuthenticatedRequest = (req) => {
  const cookieNames = parseCookieNames(req.headers.cookie);
  return [...COOKIE_AUTH_NAMES].some((name) => cookieNames.has(name));
};

const validateOrigin = (req, res, next) => {
  if (!STATE_CHANGING_METHODS.has(req.method)) return next();

  const origin = getReferencedOrigin(req);
  const isMarketingDemoRequest = req.path === '/api/public/marketing/demo-requests' && req.method === 'POST';
  const isMarketingOrigin = isMarketingDemoRequest && MARKETING_ALLOWED_ORIGINS.includes(origin);
  if (origin && !isAllowedOrigin(origin) && !isMarketingOrigin) {
    return next(new AppError('Petición bloqueada por política CSRF (origen no permitido)', 403, 'CSRF_ORIGIN_NOT_ALLOWED'));
  }

  // Bearer access tokens are not ambient browser credentials. This preserves
  // native/mobile clients that authenticate through Authorization or the
  // attendee x-refresh-token header.
  const usesExplicitHeaderAuth = hasBearerAuthorization(req) || isMobileRefreshRequest(req);
  const requiresOrigin = isCookieAuthenticatedRequest(req) && !usesExplicitHeaderAuth;

  // Requests using HttpOnly refresh cookies must prove their site context.
  // Requests without ambient cookies (login, public forms and integrations)
  // may legitimately omit Origin/Referer.
  if (requiresOrigin && !origin) {
    return next(new AppError('Petición bloqueada por política CSRF (Origin o Referer requerido)', 403, 'CSRF_ORIGIN_REQUIRED'));
  }

  next();
};

module.exports = {
  validateOrigin,
  parseCookieNames,
  getReferencedOrigin,
  isAllowedOrigin,
  isCookieAuthenticatedRequest,
};
