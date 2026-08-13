const { ALLOWED_ORIGINS } = require('../config/env');
const { AppError } = require('./errorHandler');

const validateOrigin = (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  const origin = req.headers.origin;

  if (origin) {
    if (!ALLOWED_ORIGINS.includes(origin)) {
      return next(new AppError('Petición bloqueada por política CSRF (Origin no permitido)', 403));
    }
  }

  next();
};

module.exports = { validateOrigin };
