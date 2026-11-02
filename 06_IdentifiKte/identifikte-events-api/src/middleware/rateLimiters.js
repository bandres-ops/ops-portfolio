const { RedisStore } = require('rate-limit-redis');
const { redisClient, USE_REDIS, connectRedis } = require('../config/redis');
const rateLimit = require('express-rate-limit');
const crypto = require('node:crypto');

const requestIpKey = (req) => rateLimit.ipKeyGenerator(req.ip || req.socket?.remoteAddress || 'unknown');
const opaqueIdentityKey = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

const rateLimitHandler = (message, code = 'RATE_LIMIT_EXCEEDED') => (req, res, next, options) => {
  const retryAfter = options?.resetTime
    ? Math.max(Math.ceil((options.resetTime.getTime() - Date.now()) / 1000), 0)
    : undefined;

  if (retryAfter !== undefined) {
    res.setHeader('Retry-After', String(retryAfter));
  }

  return res.status(429).json({
    success: false,
    error: {
      code,
      message,
    },
  });
};

const sendRedisCommand = (...args) => connectRedis().then(() => redisClient.sendCommand(args));

const createLimiter = ({ windowMs, limit, message, keyGenerator, skip, prefix = 'rl:', errorCode = 'RATE_LIMIT_EXCEEDED' }) => {
  if (process.env.NODE_ENV === 'test') {
    return (req, res, next) => next();
  }
  
  const options = {
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    skip,
    handler: rateLimitHandler(message, errorCode),
  };

  if (USE_REDIS) {
    options.store = new RedisStore({
      sendCommand: sendRedisCommand,
      prefix,
    });
  }

  return rateLimit(options);
};

const envLimit = (name, fallback) => {
  const value = Number.parseInt(process.env[name], 10);
  return Number.isInteger(value) && value > 0 ? value : fallback;
};

// req.user is populated exclusively by requireAuth after signature, session,
// token-version and current database-role verification. Client headers are not
// considered evidence of staff identity.
const isVerifiedStaffRequest = (req) => Boolean(req.user?.id && req.user?.role === 'staff');

const createIdentityLimiter = ({ windowMs, limit, message, prefix = 'rl:id:', identityExtractor }) => {
  return createLimiter({
    windowMs,
    limit,
    message,
    prefix,
    keyGenerator: (req, _res) => {
      let identity = identityExtractor(req);
      if (identity) {
        return `identity:${opaqueIdentityKey(String(identity).trim().toLowerCase())}`;
      }
      return requestIpKey(req);
    }
  });
};

const apiRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  limit: envLimit('API_REQUESTS_PER_IP_PER_MINUTE', 1200),
  message: 'Too many API requests. Please try again in a minute.',
  prefix: 'rl:api:',
  skip: isVerifiedStaffRequest,
});

const loginRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  limit: 5,
  message: 'Too many login attempts. Please try again in a minute.',
  prefix: 'rl:login:',
});

const loginIdentityRateLimiter = createIdentityLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: 'Demasiados intentos para esta cuenta. Por favor, intentá de nuevo en unos minutos.',
  prefix: 'rl:login:id:',
  identityExtractor: (req) => req.body?.email
});

const mfaChallengeRateLimiter = createIdentityLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: 'Demasiados intentos de verificación MFA. Intentá nuevamente más tarde.',
  prefix: 'rl:mfa:challenge:',
  identityExtractor: (req) => req.body?.challengeToken,
});

const mfaRecoveryRateLimiter = createIdentityLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: 'Demasiados intentos de recuperación MFA. Intentá nuevamente más tarde.',
  prefix: 'rl:mfa:recovery:',
  identityExtractor: (req) => req.body?.challengeToken,
});

const mfaAuthenticatedRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: 'Demasiadas operaciones MFA. Intentá nuevamente más tarde.',
  prefix: 'rl:mfa:account:',
  keyGenerator: (req) => `user:${req.user?.id || requestIpKey(req)}`,
});

const passwordResetRequestRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  message: 'Too many password reset requests. Please try again later.',
  prefix: 'rl:pw_req:',
});

const passwordResetReqIdentityRateLimiter = createIdentityLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  message: 'Se han solicitado demasiados restablecimientos para esta cuenta. Por favor, intentá más tarde.',
  prefix: 'rl:pw_req:id:',
  identityExtractor: (req) => req.body?.email
});

const passwordResetConfirmRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: 'Too many password reset attempts. Please try again later.',
  prefix: 'rl:pw_conf:',
});

const passwordResetConfIdentityRateLimiter = createIdentityLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: 'Demasiados intentos con este token. Por favor, solicitá un nuevo enlace.',
  prefix: 'rl:pw_conf:id:',
  // A reset token is a secret, not an identity. Use the IP bucket here.
  identityExtractor: () => null
});

// Protects MercadoPago checkout creation against logical abuse (spam registrations).
const checkoutRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  limit: 5,
  message: 'Too many checkout requests. Please wait a minute before trying again.',
  prefix: 'rl:checkout:',
});

// Protects public file upload endpoint.
const uploadRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  limit: 5,
  message: 'Too many upload requests. Please wait a minute before trying again.',
  prefix: 'rl:upload:',
});

const checkEmailRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: 'No se pudo procesar la solicitud. Intentá nuevamente más tarde.',
  prefix: 'rl:check-email:',
});
const couponValidationRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  limit: 20,
  message: 'No se pudo validar el cupón. Intentá nuevamente más tarde.',
  prefix: 'rl:coupon-validation:',
});
const publicEventCatalogRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  limit: 60,
  message: 'Demasiadas búsquedas de eventos. Intentá nuevamente en un minuto.',
  prefix: 'rl:event-catalog:',
});

const marketingDemoRateLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: 'Recibimos demasiadas solicitudes desde esta conexión. Intentá nuevamente más tarde.',
  prefix: 'rl:marketing-demo:ip:',
});

const marketingDemoEmailRateLimiter = createIdentityLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  message: 'Recibimos demasiadas solicitudes para este correo. Intentá nuevamente más tarde.',
  prefix: 'rl:marketing-demo:email:',
  identityExtractor: (req) => req.body?.email,
});

const attendeeAuthRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  limit: 10,
  message: 'Too many auth requests. Please try again in a minute.',
  prefix: 'rl:att_auth:',
});

const attendeeAuthIdentityRateLimiter = createIdentityLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: 'Demasiados intentos para esta cuenta. Por favor, intentá de nuevo en unos minutos.',
  prefix: 'rl:att_auth:id:',
  identityExtractor: (req) => req.body?.email
});

const attendeeIdentityLinkIpLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  message: 'No se pudo procesar la solicitud. Intenta más tarde.',
  prefix: 'rl:att_identity_link:ip:',
});

const attendeeIdentityLinkAccountLimiter = createIdentityLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: 'No se pudo procesar la solicitud. Intenta más tarde.',
  prefix: 'rl:att_identity_link:account:',
  identityExtractor: (req) => req.attendee?.id,
});

// Protects MercadoPago webhook from DoS attacks
const webhookRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  limit: 30, // 30 req/min for webhooks from MP
  message: 'Too many webhook requests.',
  prefix: 'rl:webhook:',
});

// Rate limiter for authenticated admin/staff routes - uses user_id as key when available.
// Falls back to IP for unauthenticated requests (should not happen on protected routes).
const adminApiRateLimiter = (() => {
  if (process.env.NODE_ENV === 'test') {
    return (req, res, next) => next();
  }

  const options = {
    windowMs: 60 * 1000,
    limit: 300, // Higher limit for authenticated users sharing same office/event Wi-Fi
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req, _res) => {
      // Use authenticated user ID to avoid blocking staff sharing a single IP (event venue)
      if (req.user?.id) return `user:${req.user.id}`;
      return requestIpKey(req);
    },
    handler: rateLimitHandler('Too many requests. Please slow down.'),
  };

  if (USE_REDIS) {
    options.store = new RedisStore({
      sendCommand: sendRedisCommand,
      prefix: 'rl:admin:',
    });
  }

  return rateLimit(options);
})();

// Public integrations use independent distributed buckets. The key is always
// an opaque server-side identity; raw credentials never become Redis keys.
const publicApiInvalidAuthRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  limit: envLimit('PUBLIC_API_INVALID_AUTH_PER_IP_PER_MINUTE', 30),
  message: 'Demasiados intentos de autenticación. Intentá nuevamente en un minuto.',
  prefix: 'rl:public-api:invalid-auth:',
  errorCode: 'rate_limited',
});

const emailChangeRequestRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  message: 'Se solicitaron demasiados cambios de correo. Intentá nuevamente más tarde.',
  prefix: 'rl:email_change:req:',
  keyGenerator: (req) => `user:${req.user?.id || requestIpKey(req)}`,
});

const emailChangeCancelRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: 'Demasiados intentos para cancelar el cambio de correo. Intentá nuevamente más tarde.',
  prefix: 'rl:email_change:cancel:',
});

const publicApiKeyRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  limit: envLimit('PUBLIC_API_REQUESTS_PER_KEY_PER_MINUTE', 300),
  keyGenerator: (req) => `api-key:${req.auth?.apiKeyId || requestIpKey(req)}`,
  prefix: 'rl:public-api:key:',
  message: 'Límite de solicitudes de esta API key alcanzado. Intentá nuevamente más tarde.',
  errorCode: 'rate_limited',
});

const publicApiOrganizationRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  limit: envLimit('PUBLIC_API_REQUESTS_PER_ORG_PER_MINUTE', 1000),
  keyGenerator: (req) => `organization:${req.auth?.organizationId || requestIpKey(req)}`,
  prefix: 'rl:public-api:organization:',
  message: 'Límite de solicitudes de la organización alcanzado. Intentá nuevamente más tarde.',
  errorCode: 'rate_limited',
});

const integrationRequestRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  limit: envLimit('INTEGRATION_REQUESTS_PER_USER_PER_MINUTE', 5),
  keyGenerator: (req) => `user:${req.user?.id || requestIpKey(req)}`,
  prefix: 'rl:integration-request:',
  message: 'Demasiadas solicitudes de integración. Intentá nuevamente más tarde.',
});

module.exports = {
  apiRateLimiter,
  loginRateLimiter,
  loginIdentityRateLimiter,
  mfaChallengeRateLimiter,
  mfaRecoveryRateLimiter,
  mfaAuthenticatedRateLimiter,
  passwordResetRequestRateLimiter,
  passwordResetReqIdentityRateLimiter,
  passwordResetConfirmRateLimiter,
  passwordResetConfIdentityRateLimiter,
  emailChangeRequestRateLimiter,
  emailChangeCancelRateLimiter,
  checkoutRateLimiter,
  uploadRateLimiter,
  checkEmailRateLimiter,
  couponValidationRateLimiter,
  publicEventCatalogRateLimiter,
  marketingDemoRateLimiter,
  marketingDemoEmailRateLimiter,
  webhookRateLimiter,
  adminApiRateLimiter,
  attendeeAuthRateLimiter,
  attendeeAuthIdentityRateLimiter,
  attendeeIdentityLinkIpLimiter,
  attendeeIdentityLinkAccountLimiter,
  publicApiInvalidAuthRateLimiter,
  publicApiKeyRateLimiter,
  publicApiOrganizationRateLimiter,
  integrationRequestRateLimiter,
  isVerifiedStaffRequest,
};
