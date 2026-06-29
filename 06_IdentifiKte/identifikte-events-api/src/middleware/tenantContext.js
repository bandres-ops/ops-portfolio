const { AsyncLocalStorage } = require('async_hooks');

const tenantStore = new AsyncLocalStorage();

/**
 * Middleware to establish the tenant context for the current request.
 * It expects req.user to be populated by the auth middleware.
 */
const tenantMiddleware = (req, res, next) => {
  const user = req.user;
  
  const context = {
    organizationId: user?.organizationId || null,
    isSuperadmin: user?.role === 'superadmin',
    bypassRLS: false, // Used for specific operations where RLS needs to be bypassed temporarily
  };

  tenantStore.run(context, () => {
    next();
  });
};

/**
 * Helper to run a function with a specific tenant context (e.g. bypass RLS for public routes).
 */
const runWithTenantContext = (context, fn) => {
  return tenantStore.run(context, fn);
};

module.exports = {
  tenantStore,
  tenantMiddleware,
  runWithTenantContext,
};
