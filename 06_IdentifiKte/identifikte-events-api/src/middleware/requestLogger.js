const crypto = require('crypto');
const pinoHttp = require('pino-http');
const { logger } = require('../config/logger');

const requestLogger = pinoHttp({
  logger,
  genReqId: (req) => req.headers['x-request-id'] || crypto.randomUUID(),
  customLogLevel: (req, res, err) => {
    if (err || res.statusCode >= 500) {
      return 'error';
    }

    if (res.statusCode >= 400) {
      return 'warn';
    }

    return 'info';
  },
  customSuccessMessage: (req, res) => `${req.method} ${req.url}`,
  customErrorMessage: (req, res, err) => `${req.method} ${req.url} failed`,
});

module.exports = { requestLogger };
