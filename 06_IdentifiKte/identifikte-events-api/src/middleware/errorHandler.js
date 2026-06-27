const { logger } = require('../config/logger');
const { recordError } = require('../observability/metrics');

const errorHandler = (err, req, res, next) => {
  console.error('[TEST ERROR OVERRIDE]', err);

  const statusCode = err.statusCode || 500;
  const message = err.message || 'Error interno del servidor';
  const code = err.code || 'INTERNAL_ERROR';
  const details = err.details;

  recordError({
    req,
    statusCode,
    code,
    type: err.statusCode ? 'app_error' : 'unhandled_error',
  });

  if (res?.locals) {
    res.locals.observabilityErrorCode = code;
  }

  const requestLogger = req?.log || logger;
  requestLogger.error(
    {
      err,
      statusCode,
      code,
      method: req?.method,
      path: req?.originalUrl,
    },
    'Request failed'
  );

  const payload = {
    success: false,
    error: { code, message },
  };

  if (details !== undefined) {
    payload.error.details = details;
  }

  res.status(statusCode).json(payload);
};

class AppError extends Error {
  constructor(message, statusCode, code, details) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

module.exports = { errorHandler, AppError };
