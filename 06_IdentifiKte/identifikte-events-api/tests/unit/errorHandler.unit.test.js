import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
const { errorHandler, AppError } = require('../../src/middleware/errorHandler');
const env = require('../../src/config/env');
const { recordError } = require('../../src/observability/metrics');

// Mock external dependencies
vi.mock('../../src/config/env', () => ({
  default: {
    isProduction: true
  },
  isProduction: true
}));

vi.mock('../../src/config/logger', () => ({
  logger: {
    error: vi.fn(),
  }
}));

vi.mock('../../src/observability/metrics', () => ({
  recordError: vi.fn(),
}));

describe('errorHandler Middleware', () => {
  let req;
  let res;
  let next;

  beforeEach(() => {
    req = {
      method: 'GET',
      originalUrl: '/test',
      log: { error: vi.fn() },
    };
    res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
      headersSent: false,
      locals: {},
    };
    next = vi.fn();
    vi.clearAllMocks();
  });

  describe('in production environment (isProduction = true)', () => {
    beforeAll(() => {
      env.isProduction = true;
    });

    it('should mask generic errors and not leak stack or details', () => {
      const genericError = new Error('Database connection failed (internal error string)');
      genericError.stack = 'Error: DB failure\\n    at SomeInternalFile.js:10:5';

      errorHandler(genericError, req, res, next);

      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Error interno del servidor', // Masked message
        },
      });

      // Assert payload has no details/stack
      const payload = res.json.mock.calls[0][0];
      expect(payload.error.details).toBeUndefined();
    });

    it('should expose message and status code for AppError, but still not leak stack', () => {
      const appError = new AppError('Invalid request parameters', 400, 'BAD_REQUEST');
      appError.stack = 'AppError: Invalid request parameters\\n    at ...';

      errorHandler(appError, req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'BAD_REQUEST',
          message: 'Invalid request parameters',
        },
      });

      const payload = res.json.mock.calls[0][0];
      expect(payload.error.details).toBeUndefined();
    });

    it('returns a machine-readable feature without exposing it in the message', () => {
      const featureError = new AppError('Esta funciÃ³n no estÃ¡ disponible para esta organizaciÃ³n.', 403, 'FEATURE_NOT_AVAILABLE');
      featureError.feature = 'LIVE_MAP';

      errorHandler(featureError, req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'FEATURE_NOT_AVAILABLE',
          feature: 'LIVE_MAP',
          message: 'Esta funciÃ³n no estÃ¡ disponible para esta organizaciÃ³n.',
        },
      });
    });

    it('should include explicit details if provided in AppError', () => {
      const explicitDetails = { field: 'email', reason: 'invalid format' };
      const appError = new AppError('Validation failed', 400, 'VALIDATION_ERROR', explicitDetails);

      errorHandler(appError, req, res, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed',
          details: explicitDetails,
        },
      });
      
      const payload = res.json.mock.calls[0][0];
      expect(payload.error.details).toBe(explicitDetails);
      expect(payload.error.details.stack).toBeUndefined(); // Ensure stack isn't implicitly injected
    });
  });

  describe('in development environment (isProduction = false)', () => {
    beforeAll(() => {
      env.isProduction = false;
    });

    it('should expose full error message and injected stack details for generic errors', () => {
      const genericError = new Error('Database connection failed');
      genericError.stack = 'Error: DB failure\\n    at SomeInternalFile.js:10:5';

      errorHandler(genericError, req, res, next);

      expect(res.status).toHaveBeenCalledWith(500);
      
      const payload = res.json.mock.calls[0][0];
      expect(payload.error.message).toBe('Database connection failed');
      expect(payload.error.details).toBeDefined();
      expect(payload.error.details.stack).toBe(genericError.stack);
      expect(payload.error.details.rawError).toBe('Error: Database connection failed');
    });
  });
});
