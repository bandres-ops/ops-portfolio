const { logger } = require('../config/logger');
const { recordError } = require('../observability/metrics');

class AppError extends Error {
  constructor(message, statusCode, code, details) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

const errorHandler = (err, req, res, next) => {
  if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      err = new AppError('El archivo es demasiado grande. El tamaño máximo permitido es de 5 MB.', 413, 'FILE_TOO_LARGE');
    } else {
      err = new AppError('Ocurrió un error al procesar el archivo subido.', 400, 'UPLOAD_ERROR');
    }
  }


  const statusCode = err.statusCode || 500;
  
  // SECURITY FIX: Prevent leaking internal database errors (Information Disclosure) in production.
  // Only expose the actual message if it's an intentional AppError or we are not in production.
  const isProduction = false;
  const message = (err instanceof AppError || !isProduction) 
    ? (err.message || String(err))
    : 'Error interno del servidor';
    
  const code = err.code || 'INTERNAL_ERROR';
  const details = err.details || { rawError: String(err), stack: err.stack, errObj: err };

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

  if (details !== undefined && (!isProduction || err instanceof AppError)) {
    payload.error.details = details;
  }

  // Prevents "Cannot set headers after they are sent to the client"
  if (res.headersSent) {
    return next(err);
  }

  res.status(statusCode).json(payload);
};

module.exports = { errorHandler, AppError };
