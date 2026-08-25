const db = require('../config/database');
const { AppError } = require('./errorHandler');
const { tenantStore } = require('./tenantContext');
const { requireFeature, resolveLimits } = require('../services/billing/featureEntitlementService');

const getConfiguredLimit = (limits = {}, resourceType) => resourceType === 'attendees'
  ? (limits.max_attendees_per_event ?? limits.attendees)
  : limits[resourceType];

const isWithinLimit = (currentUsage, limit) => limit === undefined || limit === -1 || currentUsage <= limit;

const resolveLimitOrganizationId = (context, requestedOrganizationId = null) => (
  context?.scope === 'global'
    ? (requestedOrganizationId || context.organizationId || null)
    : (context?.organizationId || null)
);

/**
 * Limit Checker Middleware
 *
 * Checks if the organization has reached the limit for a specific resource
 * based on their active plan.
 *
 * @param {string} resourceType - The type of resource to check ('events', 'attendees', 'staff', 'storage', 'emails', 'qrs', 'api_calls')
 * @param {object} options - Optional parameters like eventId
 */
const checkOrgLimit = async (organizationId, resourceType, options = {}, client = db) => {
  // Use the same canonical entitlement resolver as feature gates. This keeps
  // resource limits and feature access consistent for legacy/sparse plan rows.
  const limits = await resolveLimits(organizationId, options.eventId || null, client);
  const limit = getConfiguredLimit(limits, resourceType);

  if (limit === undefined || limit === -1) {
    return true;
  }

  // 2. Count current usage depending on resource type
  let currentUsage = 0;

  switch (resourceType) {
    case 'events': {
      const countRes = await client.query(`SELECT COUNT(*) FROM events_base WHERE organization_id = $1 AND status != 'archived'`, [organizationId]);
      currentUsage = parseInt(countRes.rows[0].count, 10);
      break;
    }
    case 'attendees': {
      if (!options.eventId) {
        // Fallback if eventId is missing, though we should always pass it
        return true; 
      }
      const countRes = await client.query(`SELECT COUNT(*) FROM registrations_base WHERE organization_id = $1 AND event_id = $2`, [organizationId, options.eventId]);
      currentUsage = parseInt(countRes.rows[0].count, 10);
      break;
    }
    case 'staff': {
      const countRes = await client.query(`SELECT COUNT(*) FROM staff WHERE organization_id = $1 AND status = 'active'`, [organizationId]);
      currentUsage = parseInt(countRes.rows[0].count, 10);
      break;
    }
    case 'emails': {
      const countRes = await client.query(`
        SELECT COUNT(*) FROM email_jobs 
        WHERE organization_id = $1 
        AND created_at >= date_trunc('month', CURRENT_DATE)
      `, [organizationId]);
      currentUsage = parseInt(countRes.rows[0].count, 10);
      break;
    }
  }

  // 3. Check against limit
  if (!isWithinLimit(currentUsage + 1, limit)) {
    throw new AppError(`Límite de plan excedido para: ${resourceType}. Máximo permitido: ${limit}`, 402, 'PLAN_LIMIT_REACHED');
  }

  return true;
};

const checkLimits = (resourceType) => {
  return async (req, res, next) => {
    try {
      const context = tenantStore.getStore();
      if (!context) {
        throw new AppError('Tenant context missing', 500);
      }

      const { organizationId } = context;
      // A tenant-scoped request cannot select another organization through
      // client input. Global callers must still provide an explicit target.
      const orgIdToCheck = resolveLimitOrganizationId(context, req.body?.organization_id);
      const eventId = req.params?.eventId || req.params?.id || req.body?.event_id;

      if (!orgIdToCheck) {
        return next();
      }

      await checkOrgLimit(orgIdToCheck, resourceType, { eventId });

      next();
    } catch (error) {
      next(error);
    }
  };
};

module.exports = {
  checkLimits,
  checkOrgLimit,
  checkPlanFeature: requireFeature,
  getConfiguredLimit,
  isWithinLimit,
  resolveLimitOrganizationId,
};
