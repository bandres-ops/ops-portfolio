const { observeRequest, getRouteLabel } = require('../observability/metrics');

const observabilityMiddleware = (req, res, next) => {
  const startedAt = process.hrtime.bigint();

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
