const pino = require('pino');

const serializeError = (error) => {
  if (!error || typeof error !== 'object') return error;
  const source = error.raw && typeof error.raw === 'object' ? error.raw : error;
  const serialized = {
    type: source.name || source.constructor?.name || 'Error',
    message: typeof source.message === 'string' ? source.message : undefined,
    stack: typeof source.stack === 'string' ? source.stack : undefined,
  };
  if (typeof source.code === 'string' || typeof source.code === 'number') serialized.code = source.code;
  if (Number.isInteger(source.statusCode)) serialized.statusCode = source.statusCode;
  return serialized;
};

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  base: {
    service: 'identifikte-events-api',
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  serializers: { err: serializeError },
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
      'req.body.code',
      'req.body.cardCode',
      'req.body.participantCredential',
      'req.body.participant_credential',
      'req.body.setupToken',
      'req.body.challengeToken',
      'req.body.recoveryCode',
      'req.body.recoveryCodes',
      'req.body.secret',
      'req.body.otpauthUrl',
      'setupToken',
      'challengeToken',
      'recoveryCode',
      'recoveryCodes',
      'mfa_secret',
      'secret',
      'otpauthUrl',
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

module.exports = { logger, serializeError };

