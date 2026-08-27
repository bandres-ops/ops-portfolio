const { AppError } = require('./errorHandler');
const { tenantStore } = require('./tenantContext');
const { logger } = require('../config/logger');
const apiKeyService = require('../services/apiKeyService');
const { SUPPORTED_API_KEY_SCOPES } = require('../services/apiKeyRegistry');

const invalidApiKey = () => new AppError('Invalid or inactive API key.', 401, 'invalid_api_key');

const authenticateApiKey = async (req, res, next) => {
  try {
    const header = req.headers?.authorization;
    if (Array.isArray(header) || typeof header !== 'string') throw invalidApiKey();
    const match = header.match(/^Bearer (\S+)$/);
    if (!match) throw invalidApiKey();
    const principal = await apiKeyService.authenticate(match[1]);
    req.auth = principal;
    return tenantStore.run({
      scope: 'tenant',
      organizationId: principal.organizationId,
      isSuperadmin: false,
      globalAuthorization: false,
      actor: { type: 'api_key', id: principal.apiKeyId },
    }, () => next());
  } catch (error) {
    if (error?.code === 'invalid_api_key' || error?.code === 'API_KEY_HASH_SECRET_MISSING') {
      logger.warn({ prefix: undefined, reason: error.code, path: req.path }, 'API key authentication failed');
      res.setHeader('WWW-Authenticate', 'Bearer');
      return next(error.code === 'invalid_api_key' ? error : invalidApiKey());
    }
    return next(error);
  }
};

const requireApiScope = (...requiredScopes) => (req, _res, next) => {
  const scopes = new Set((Array.isArray(req.auth?.scopes) ? req.auth.scopes : [])
    .filter((scope) => SUPPORTED_API_KEY_SCOPES.includes(scope)));
  const required = requiredScopes.flat().filter(Boolean);
  if (req.auth?.type !== 'API_KEY' || required.length === 0 || required.some((scope) => !SUPPORTED_API_KEY_SCOPES.includes(scope) || !scopes.has(scope))) {
    return next(new AppError('This API key does not have access to this resource.', 403, 'insufficient_scope'));
  }
  next();
};

module.exports = { authenticateApiKey, requireApiScope };
