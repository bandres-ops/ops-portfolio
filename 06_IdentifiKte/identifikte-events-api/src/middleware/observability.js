const { observeRequest, getRouteLabel } = require('../observability/metrics');
const { Sentry } = require('../config/sentry');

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
  });

  next();
};

module.exports = {
  observabilityMiddleware,
};
