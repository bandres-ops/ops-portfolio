const crypto = require('crypto');
const pinoHttp = require('pino-http');
const { logger } = require('../config/logger');

const redactUrl = (url) => {
  if (!url) return url;
  try {
    const urlObj = new URL(url, 'http://localhost');
    const sensitiveKeys = ['token', 'password', 'key', 'secret', 'mercadopago_token'];
    for (const key of sensitiveKeys) {
      if (urlObj.searchParams.has(key)) {
        urlObj.searchParams.set(key, '[REDACTED]');
      }
    }
    return urlObj.pathname + urlObj.search;
  } catch {
    return url;
  }
};

const requestLogger = pinoHttp({
  logger,
  genReqId: () => crypto.randomUUID(),
  customLogLevel: (_req, res, err) => {
    if (err || res.statusCode >= 500) {
      return 'error';
    }

    if (res.statusCode >= 400) {
      return 'warn';
    }

    return 'info';
  },
  customProps: (req) => {
    const correlationId = crypto.randomUUID();
    req.correlationId = correlationId;
    return {
      correlation_id: correlationId,
    };
  },
  serializers: {
    req: (req) => {
      const sanitized = pinoHttp.stdSerializers.req(req);
      if (sanitized.url) {
        sanitized.url = redactUrl(sanitized.url);
      }
      return sanitized;
    }
  },
  customSuccessMessage: (req) => `${req.method} ${req.path || (req.url ? req.url.split('?')[0] : '')}`,
  customErrorMessage: (req) => `${req.method} ${req.path || (req.url ? req.url.split('?')[0] : '')} failed`,
});

module.exports = { requestLogger };
