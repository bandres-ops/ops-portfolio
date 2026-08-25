const { AsyncLocalStorage } = require('async_hooks');

const tenantStore = new AsyncLocalStorage();

const createContextError = (code, message) => {
  const error = new Error(message);
  error.code = code;
  error.statusCode = 500;
  return error;
};

const isAuthorizedGlobalActor = (actor) => Boolean(
  actor && (
    actor.role === 'superadmin'
    || actor.role === 'saas_owner'
    || actor.type === 'system_auth'
    || actor.type === 'internal_webhook'
    || actor.type === 'worker'
  )
);

/**
 * Middleware to establish the tenant context for the current request.
 * It expects req.user to be populated by the auth middleware.
 */
const tenantMiddleware = (req, res, next) => {
  const user = req.user;
  
  const context = {
    organizationId: user?.organizationId || null,
    scope: user?.role === 'superadmin' || user?.role === 'saas_owner' ? 'global' : 'tenant',
    isSuperadmin: user?.role === 'superadmin' || user?.role === 'saas_owner',
    globalAuthorization: user?.role === 'superadmin' || user?.role === 'saas_owner',
    actor: user?.role === 'superadmin' || user?.role === 'saas_owner'
      ? { role: user.role, id: user.id }
      : null,
    reason: user?.role === 'superadmin' || user?.role === 'saas_owner'
      ? 'authenticated-superadmin-request'
      : null,
  };

  tenantStore.run(context, () => {
    next();
  });
};

/**
 * Helper to run a function with a specific tenant context (e.g. bypass RLS for public routes).
 */
const runWithTenantContext = (context, fn) => {
  if (context?.scope === 'global' || context?.bypassRLS === true) {
    if (context.globalAuthorization !== true || !isAuthorizedGlobalActor(context.actor)) {
      throw createContextError('GLOBAL_CONTEXT_FORBIDDEN', 'Global database access requires explicit authorization');
    }
  }
  return tenantStore.run(context, fn);
};

const runWithGlobalContext = ({ actor, reason } = {}, fn) => {
  if (!isAuthorizedGlobalActor(actor)) {
    throw createContextError('GLOBAL_CONTEXT_FORBIDDEN', 'Global database access requires an authorized actor');
  }
  if (!reason) {
    throw createContextError('GLOBAL_CONTEXT_REASON_REQUIRED', 'Global database access requires an audit reason');
  }
  return tenantStore.run({
    scope: 'global',
    isSuperadmin: true,
    globalAuthorization: true,
    actor,
    reason,
  }, fn);
};

module.exports = {
  tenantStore,
  tenantMiddleware,
  runWithTenantContext,
  runWithGlobalContext,
  isAuthorizedGlobalActor,
};
