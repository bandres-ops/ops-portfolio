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

const apiRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  limit: 100,
  message: 'Too many API requests. Please try again in a minute.',
});

const loginRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  limit: 5,
  message: 'Too many login attempts. Please try again in a minute.',
});

const passwordResetRequestRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 3,
  message: 'Too many password reset requests. Please try again later.',
});

const passwordResetConfirmRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: 'Too many password reset attempts. Please try again later.',
});

module.exports = {
  apiRateLimiter,
  loginRateLimiter,
  passwordResetRequestRateLimiter,
  passwordResetConfirmRateLimiter,
};
