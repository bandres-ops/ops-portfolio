const { logger } = require('../config/logger');
const { recordError } = require('../observability/metrics');
const fs = require('fs');

const errorHandler = (err, req, res, next) => {
  fs.writeFileSync('last_error.json', JSON.stringify({
    message: err.message,
    stack: err.stack,
    name: err.name,
    code: err.code
  }, null, 2));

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
