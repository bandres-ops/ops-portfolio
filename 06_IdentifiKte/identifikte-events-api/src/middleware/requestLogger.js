const crypto = require('crypto');
const pinoHttp = require('pino-http');
const { logger, serializeError } = require('../config/logger');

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

const SAFE_RESPONSE_HEADERS = new Set([
  'cache-control',
  'content-length',
  'content-type',
  'x-correlation-id',
  'x-request-id',
]);

const filterHeaders = (headers, allowedHeaders) => Object.fromEntries(
  Object.entries(headers || {})
    .filter(([name]) => allowedHeaders.has(name.toLowerCase()))
);

const serializeRequest = (req) => {
  // pino-http wraps custom serializers with its standard serializers first.
  // Use that shape directly when present; otherwise serialize a raw request.
  const serialized = req.raw
    ? {
      id: req.id,
      method: req.method,
      url: req.url,
      headers: req.headers,
      remoteAddress: req.remoteAddress,
      remotePort: req.remotePort,
    }
    : pinoHttp.stdSerializers.req(req);
  if (serialized.url) serialized.url = redactUrl(serialized.url);
  // Request authentication material is never useful in logs. Keep ordinary
  // headers for diagnostics while excluding credentials structurally.
  serialized.headers = filterHeaders(serialized.headers, new Set(
    Object.keys(serialized.headers || {}).filter((name) => !/^(authorization|proxy-authorization|cookie|set-cookie|(?:x-)?(?:access|refresh|session|auth)[-_]?token)$/i.test(name))
  ));
  return serialized;
};

const serializeResponse = (res) => {
  // pino-http also wraps response serializers. Its serialized response has a
  // `raw` reference and already contains the captured headers/status code.
  const serialized = res.raw
    ? { statusCode: res.statusCode, headers: res.headers }
    : pinoHttp.stdSerializers.res(res);
  // Use a response-header allowlist so cookies, tokens, auth challenges, and
  // future credential headers cannot enter logs. This only shapes log output;
  // the live ServerResponse and headers sent to the client are untouched.
  serialized.headers = filterHeaders(serialized.headers, SAFE_RESPONSE_HEADERS);
  return serialized;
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
    err: serializeError,
    req: serializeRequest,
    res: serializeResponse,
  },
  customSuccessMessage: (req) => `${req.method} ${req.path || (req.url ? req.url.split('?')[0] : '')}`,
  customErrorMessage: (req) => `${req.method} ${req.path || (req.url ? req.url.split('?')[0] : '')} failed`,
});

module.exports = { requestLogger, redactUrl, serializeRequest, serializeResponse };
