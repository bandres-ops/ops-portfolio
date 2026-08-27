const crypto = require('crypto');
const pinoHttp = require('pino-http');
const { logger } = require('../config/logger');

const SAFE_CORRELATION_ID = /^[A-Za-z0-9._:-]{1,128}$/;
const SIGNED_URL_KEYS = new Set([
  'token', 'password', 'key', 'secret', 'signature', 'sig', 'jwt', 'auth', 'credentials', 'access_token', 'refresh_token', 'client_secret', 'api_key',
  'expires', 'x-amz-algorithm', 'x-amz-credential', 'x-amz-date',
  'x-amz-expires', 'x-amz-signedheaders', 'x-amz-signature', 'x-amz-security-token',
  'x-goog-algorithm', 'x-goog-credential', 'x-goog-date', 'x-goog-expires',
  'x-goog-signedheaders', 'x-goog-signature', 'mercadopago_token',
]);

const redactUrl = (url) => {
  if (!url) return url;
  try {
    const urlObj = new URL(url, 'http://localhost');
    let containsSecret = false;
    for (const key of urlObj.searchParams.keys()) {
      if (SIGNED_URL_KEYS.has(key.toLowerCase()) || key.toLowerCase().startsWith('x-amz-') || key.toLowerCase().startsWith('x-goog-')) {
        containsSecret = true;
        break;
      }
    }
    return containsSecret ? `${urlObj.pathname}?query=[REDACTED]` : urlObj.pathname + urlObj.search;
  } catch {
    return url;
  }
};

const requestLogger = pinoHttp({
  logger,
  genReqId: (req) => {
    const incoming = req.headers['x-correlation-id'] || req.headers['x-request-id'];
    const correlationId = typeof incoming === 'string' && SAFE_CORRELATION_ID.test(incoming)
      ? incoming
      : crypto.randomUUID();
    req.correlationId = correlationId;
    return correlationId;
  },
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
    const correlationId = req.correlationId || req.id || crypto.randomUUID();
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

module.exports = { requestLogger, redactUrl };
