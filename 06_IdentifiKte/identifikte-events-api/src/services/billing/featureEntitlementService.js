const db = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');

const FEATURE_CODES = Object.freeze({
  TICKET_SALES: 'TICKET_SALES',
  QR: 'QR',
  SCANNER: 'SCANNER',
  ESSENTIAL_ANALYTICS: 'ESSENTIAL_ANALYTICS',
  BASIC_FORMS: 'BASIC_FORMS',
  FORMS: 'FORMS',
  LIVE_MAP: 'LIVE_MAP',
  GPS_TRACKING: 'GPS_TRACKING',
  FILE_UPLOADS: 'FILE_UPLOADS',
  ADVANCED_FORMS: 'ADVANCED_FORMS',
  ADVANCED_ANALYTICS: 'ADVANCED_ANALYTICS',
  ADVANCED_BRANDING: 'ADVANCED_BRANDING',
  FREE_EVENTS: 'FREE_EVENTS',
  OPERATION_GROUPS: 'OPERATION_GROUPS',
  VEHICLE_TRACKING: 'VEHICLE_TRACKING',
  CHECKPOINTS: 'CHECKPOINTS',
  LIVE_OPERATIONS: 'LIVE_OPERATIONS',
  ADVANCED_EXPORTS: 'ADVANCED_EXPORTS',
  AUTOMATIONS: 'AUTOMATIONS',
  WHITE_LABEL: 'WHITE_LABEL',
  CUSTOM_INTEGRATIONS: 'CUSTOM_INTEGRATIONS',
});

// The first key is canonical. Remaining keys are compatibility fallbacks for
// plans created before the entitlement model was normalized. Explicit custom
// values always win, so Enterprise overrides remain independent per feature.
const FEATURE_LIMIT_KEYS = Object.freeze({
  TICKET_SALES: ['allows_ticket_sales'],
  QR: ['allows_qr'],
  SCANNER: ['allows_scanner'],
  ESSENTIAL_ANALYTICS: ['allows_basic_reports'],
  BASIC_FORMS: ['allows_basic_forms'],
  FORMS: ['allows_forms'],
  LIVE_MAP: ['allows_live_map'],
  GPS_TRACKING: ['allows_gps_tracking', 'allows_live_map'],
  FILE_UPLOADS: ['allows_file_uploads'],
  ADVANCED_FORMS: ['allows_advanced_forms'],
  ADVANCED_ANALYTICS: ['allows_advanced_analytics'],
  ADVANCED_BRANDING: ['allows_advanced_branding'],
  FREE_EVENTS: ['allows_free_events'],
  OPERATION_GROUPS: ['allows_operation_groups', 'allows_operational_tools'],
  VEHICLE_TRACKING: ['allows_vehicle_tracking', 'allows_operational_tools'],
  CHECKPOINTS: ['allows_checkpoints', 'allows_operational_tools'],
  LIVE_OPERATIONS: ['allows_live_operations', 'allows_operational_tools'],
  ADVANCED_EXPORTS: ['allows_advanced_exports'],
  AUTOMATIONS: ['allows_automations'],
  WHITE_LABEL: ['allows_white_label'],
  CUSTOM_INTEGRATIONS: ['allows_custom_integrations'],
});

const mergePlanLimits = (...limitSets) => limitSets.reduce(
  (merged, limits) => ({ ...merged, ...(limits || {}) }),
  {}
);

const resolveLimits = async (organizationId, eventId = null, client = db) => {
  const result = await client.query(`
    SELECT base_plan.limits AS base_limits,
           sub_plan.limits AS subscription_limits,
           event_plan.limits AS event_limits,
           o.plan_overrides AS organization_overrides
    FROM organizations o
    JOIN plans base_plan ON o.active_plan_id = base_plan.id
    LEFT JOIN subscriptions sub ON sub.organization_id = o.id AND sub.status = 'active'
    LEFT JOIN plans sub_plan ON sub.plan_id = sub_plan.id
    LEFT JOIN events_base e ON e.id = $2 AND e.organization_id = o.id
    LEFT JOIN event_entitlements entitlement ON entitlement.event_id = e.id
      AND entitlement.organization_id = e.organization_id
      AND entitlement.status = 'active'
    LEFT JOIN plans event_plan ON entitlement.plan_code = event_plan.plan_code
    WHERE o.id = $1
    ORDER BY entitlement.created_at DESC NULLS LAST, sub.created_at DESC NULLS LAST
    LIMIT 1
  `, [organizationId, eventId]);

  if (result.rows.length === 0) {
    throw new AppError('Organización no encontrada o sin plan', 404);
  }
  const row = result.rows[0];
  return mergePlanLimits(
    row.base_limits,
    row.subscription_limits,
    row.event_limits,
    row.organization_overrides,
    row.limits
  );
};

const hasFeatureFromLimits = (limits, featureCode) => {
  const keys = FEATURE_LIMIT_KEYS[featureCode] || [featureCode];
  const configuredKey = keys.find((key) => typeof limits?.[key] === 'boolean');
  return configuredKey ? limits[configuredKey] === true : false;
};

const hasFeature = async (organizationId, eventId, featureCode, client = db) => {
  const limits = await resolveLimits(organizationId, eventId, client);
  return hasFeatureFromLimits(limits, featureCode);
};

const requireFeature = (featureCode, options = {}) => async (req, res, next) => {
  try {
    if (options.when && !options.when(req)) return next();
    const organizationId = options.organizationId?.(req)
      || req.tenant?.organizationId
      || req.user?.organizationId;
    const eventId = options.eventId?.(req)
      || req.params?.eventId
      || req.params?.id
      || null;

    const isExplicitGlobalOperator = ['superadmin', 'saas_owner'].includes(req.user?.role);
    if (isExplicitGlobalOperator || (organizationId && await hasFeature(organizationId, eventId, featureCode))) {
      return next();
    }
    if (!organizationId) throw new AppError('Contexto de organización requerido.', 403, 'TENANT_CONTEXT_REQUIRED');
    throw new AppError(`Esta función requiere el plan Pro o Enterprise: ${featureCode}.`, 403, 'PLAN_FEATURE_UNAVAILABLE');
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  FEATURE_CODES,
  mergePlanLimits,
  resolveLimits,
  hasFeature,
  hasFeatureFromLimits,
  requireFeature,
};
