const { observeRequest, getRouteLabel } = require('../observability/metrics');
const { logger } = require('../config/logger');
const { Sentry } = require('../config/sentry');

const SLOW_REQUEST_MS = Number(process.env.SLOW_REQUEST_MS || 1000);

const observabilityMiddleware = (req, res, next) => {
  const startedAt = process.hrtime.bigint();

  if (req.correlationId && Sentry && typeof Sentry.setTag === 'function') {
    Sentry.setTag('correlation_id', req.correlationId);
  }

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    req.observabilityRouteLabel = getRouteLabel(req);
    observeRequest({
      req,
      statusCode: res.statusCode,
      durationMs,
      errorCode: res.locals?.observabilityErrorCode || null,
    });
    if (durationMs >= SLOW_REQUEST_MS) {
      logger.warn({
        request_id: req.id,
        correlation_id: req.correlationId,
        method: req.method,
        route: req.observabilityRouteLabel,
        status_code: res.statusCode,
        duration_ms: Math.round(durationMs),
      }, 'Slow request observed');
    }
  });

  next();
};

module.exports = {
  observabilityMiddleware,
};
