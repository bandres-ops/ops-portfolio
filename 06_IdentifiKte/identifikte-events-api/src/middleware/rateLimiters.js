const { RedisStore } = require('rate-limit-redis');
const { redisClient, USE_REDIS } = require('../config/redis');
const rateLimit = require('express-rate-limit');

const rateLimitHandler = (message) => (req, res, next, options) => {
  const retryAfter = options?.resetTime
    ? Math.max(Math.ceil((options.resetTime.getTime() - Date.now()) / 1000), 0)
    : undefined;

  if (retryAfter !== undefined) {
    res.setHeader('Retry-After', String(retryAfter));
  }

  return res.status(429).json({
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message,
    },
  });
};

const createLimiter = ({ windowMs, limit, message, keyGenerator, prefix = 'rl:' }) => {
  if (process.env.NODE_ENV === 'test') {
    return (req, res, next) => next();
  }
  
  const options = {
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    handler: rateLimitHandler(message),
  };

  if (USE_REDIS) {
    options.store = new RedisStore({
      sendCommand: (...args) => redisClient.sendCommand(args),
      prefix,
    });
  }

  return rateLimit(options);
};

const createIdentityLimiter = ({ windowMs, limit, message, prefix = 'rl:id:', identityExtractor }) => {
  return createLimiter({
    windowMs,
    limit,
    message,
    prefix,
    keyGenerator: (req, res) => {
      let identity = identityExtractor(req);
      if (identity) {
        return `identity:${String(identity).trim().toLowerCase()}`;
      }
      return rateLimit.ipKeyGenerator(req, res);
    }
  });
};

const apiRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  limit: 100,
  message: 'Too many API requests. Please try again in a minute.',
  prefix: 'rl:api:',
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
  identityExtractor: (req) => req.body?.token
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
  identityExtractor: (req) => req.body?.email || req.body?.token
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
    keyGenerator: (req, res) => {
      // Use authenticated user ID to avoid blocking staff sharing a single IP (event venue)
      if (req.user?.id) return `user:${req.user.id}`;
      return rateLimit.ipKeyGenerator(req, res);
    },
    handler: rateLimitHandler('Too many requests. Please slow down.'),
  };

  if (USE_REDIS) {
    options.store = new RedisStore({
      sendCommand: (...args) => redisClient.sendCommand(args),
      prefix: 'rl:admin:',
    });
  }

  return rateLimit(options);
})();

module.exports = {
  apiRateLimiter,
  loginRateLimiter,
  loginIdentityRateLimiter,
  passwordResetRequestRateLimiter,
  passwordResetReqIdentityRateLimiter,
  passwordResetConfirmRateLimiter,
  passwordResetConfIdentityRateLimiter,
  checkoutRateLimiter,
  uploadRateLimiter,
  webhookRateLimiter,
  adminApiRateLimiter,
  attendeeAuthRateLimiter,
  attendeeAuthIdentityRateLimiter,
};
