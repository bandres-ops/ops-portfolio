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
  if (process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'development') {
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

const passwordResetRequestRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  message: 'Too many password reset requests. Please try again later.',
  prefix: 'rl:pw_req:',
});

const passwordResetConfirmRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: 'Too many password reset attempts. Please try again later.',
  prefix: 'rl:pw_conf:',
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
  passwordResetRequestRateLimiter,
  passwordResetConfirmRateLimiter,
  checkoutRateLimiter,
  uploadRateLimiter,
  webhookRateLimiter,
  adminApiRateLimiter,
  attendeeAuthRateLimiter,
};
