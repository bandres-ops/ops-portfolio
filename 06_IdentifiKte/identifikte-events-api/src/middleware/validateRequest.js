const { ZodError } = require('zod');
const { AppError } = require('./errorHandler');

const formatIssues = (issues) =>
  issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
    code: issue.code,
  }));

const validateRequest = ({ body, params, query } = {}) => (req, res, next) => {
  try {
    if (params) {
      req.params = params.parse(req.params);
    }

    if (query) {
      // Express 5 exposes query through a getter: assignment silently loses
      // coercions and defaults. Shadow it with the validated request value.
      Object.defineProperty(req, 'query', {
        value: query.parse(req.query), writable: true, configurable: true, enumerable: true,
      });
    }

    if (body) {
      req.body = body.parse(req.body);
    }

    next();
  } catch (err) {
    if (err instanceof ZodError) {
      return next(
        new AppError(
          'Datos de entrada inválidos',
          400,
          'VALIDATION_ERROR',
          formatIssues(err.issues)
        )
      );
    }

    next(err);
  }
};

module.exports = { validateRequest };
