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
      req.query = query.parse(req.query);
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
