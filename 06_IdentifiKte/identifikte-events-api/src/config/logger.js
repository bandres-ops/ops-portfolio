const pino = require('pino');

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  base: {
    service: 'identifikte-events-api',
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.body.password',
      'req.body.passwordHash',
      'req.body.password_hash',
      'req.body.token',
      'req.body.refreshToken',
      'req.body.accessToken',
      'req.body.tokens.accessToken',
      'req.body.tokens.refreshToken',
      'req.query.token',
      'req.query.refreshToken',
      'req.body.email',
      'req.body.full_name',
      'req.body.fullName',
      'req.body.dni',
      'req.body.phone',
      'req.body.newPassword',
      'password',
      'passwordHash',
      'password_hash',
      'token',
      'refreshToken',
      'accessToken',
      'cookie',
      'authorization',
      'cookies',
    ],
    remove: true,
  },
});

module.exports = { logger };
