const db = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');

const FEATURE_CODES = Object.freeze({
  TICKET_SALES: 'TICKET_SALES',
  QR: 'QR',
  SCANNER: 'SCANNER',
  ESSENTIAL_ANALYTICS: 'ESSENTIAL_ANALYTICS',
  OPERATIONAL_ANALYTICS: 'OPERATIONAL_ANALYTICS',
  BASIC_FORMS: 'BASIC_FORMS',
  FORMS: 'FORMS',
  LIVE_MAP: 'LIVE_MAP',
  GPS_TRACKING: 'GPS_TRACKING',
  FILE_UPLOADS: 'FILE_UPLOADS',
  ADVANCED_FORMS: 'ADVANCED_FORMS',
  ADVANCED_ANALYTICS: 'ADVANCED_ANALYTICS',
  ADVANCED_BRANDING: 'ADVANCED_BRANDING',
  FREE_EVENTS: 'FREE_EVENTS',
  CASHLESS: 'CASHLESS',
  OPERATION_GROUPS: 'OPERATION_GROUPS',
  VEHICLE_TRACKING: 'VEHICLE_TRACKING',
  CHECKPOINTS: 'CHECKPOINTS',
  LIVE_OPERATIONS: 'LIVE_OPERATIONS',
  ADVANCED_EXPORTS: 'ADVANCED_EXPORTS',
  AUTOMATIONS: 'AUTOMATIONS',
  ADVANCED_AUTOMATIONS: 'ADVANCED_AUTOMATIONS',
  WHITE_LABEL: 'WHITE_LABEL',
  CUSTOM_INTEGRATIONS: 'CUSTOM_INTEGRATIONS',
  OUTBOUND_WEBHOOKS: 'OUTBOUND_WEBHOOKS',
  CUSTOM_EMAIL_SENDER: 'CUSTOM_EMAIL_SENDER',
  TICKET_TRANSFERS: 'TICKET_TRANSFERS',
});

const FEATURE_NOT_AVAILABLE_CODE = 'FEATURE_NOT_AVAILABLE';

const createFeatureUnavailableError = (
  featureCode,
  code = FEATURE_NOT_AVAILABLE_CODE,
  message = 'Esta función no está disponible para esta organización.'
) => {
  const error = new AppError(message, 403, code);
  error.feature = featureCode;
  return error;
};

// These are the canonical persisted entitlement keys. Migration 0055 populated
// the independent operational keys for historical plans, so the old generic
// `allows_operational_tools` flag must not remain a runtime fallback: doing so
// would grant unrelated features whenever a specific key is absent.
//
// The GPS alias is retained because migration 0055 explicitly normalized the
// historical `allows_live_map` value into GPS capability. It is deliberately
// scoped to GPS and is not a generic operational fallback.
const FEATURE_LIMIT_KEYS = Object.freeze({
  TICKET_SALES: ['allows_ticket_sales'],
  QR: ['allows_qr'],
  SCANNER: ['allows_scanner'],
  ESSENTIAL_ANALYTICS: ['allows_basic_reports'],
  // Operational Analytics is the event-scoped analytics surface. It reuses
  // the established Pro/Enterprise advanced analytics commercial capability
  // until a separate catalog key is intentionally introduced.
  OPERATIONAL_ANALYTICS: ['allows_operational_analytics', 'allows_advanced_analytics'],
  BASIC_FORMS: ['allows_basic_forms'],
  FORMS: ['allows_forms'],
  LIVE_MAP: ['allows_live_map'],
  GPS_TRACKING: ['allows_gps_tracking', 'allows_live_map'],
  FILE_UPLOADS: ['allows_file_uploads'],
  ADVANCED_FORMS: ['allows_advanced_forms'],
  ADVANCED_ANALYTICS: ['allows_advanced_analytics'],
  ADVANCED_BRANDING: ['allows_advanced_branding'],
  FREE_EVENTS: ['allows_free_events'],
  CASHLESS: ['allows_cashless'],
  OPERATION_GROUPS: ['allows_operation_groups'],
  VEHICLE_TRACKING: ['allows_vehicle_tracking'],
  CHECKPOINTS: ['allows_checkpoints'],
  LIVE_OPERATIONS: ['allows_live_operations'],
  ADVANCED_EXPORTS: ['allows_advanced_exports'],
  AUTOMATIONS: ['allows_automations'],
  ADVANCED_AUTOMATIONS: ['allows_advanced_automations'],
  WHITE_LABEL: ['allows_white_label'],
  CUSTOM_INTEGRATIONS: ['allows_custom_integrations'],
  OUTBOUND_WEBHOOKS: ['allows_outbound_webhooks'],
  CUSTOM_EMAIL_SENDER: ['allows_custom_email_sender'],
  TICKET_TRANSFERS: ['allows_ticket_transfers'],
});

const BOOLEAN_LIMIT_KEYS = new Set(Object.values(FEATURE_LIMIT_KEYS).flat());

// A plan bought for the organization must never lose capabilities because an
// older event entitlement was created while the organization had a lower
// tier.  Keep the highest commercial tier as the source of plan limits; the
// organization overrides remain the deliberate final exception.
const PLAN_TIER = Object.freeze({
  standard: 1,
  starter: 1,
  pro: 2,
  professional: 2,
  legacy_pro: 2,
  enterprise: 3,
});

const getPlanTier = (planCode) => PLAN_TIER[
  String(planCode || '').trim().toLowerCase().replace(/[\s-]+/g, '_')
] || 0;

const selectHighestPlan = (plans) => plans.reduce((selected, candidate) => {
  if (!candidate?.limits) return selected;
  if (!selected || getPlanTier(candidate.planCode) > getPlanTier(selected.planCode)) return candidate;
  return selected;
}, null);

// Boolean feature limits are tri-state at every override layer: true and
// false are explicit decisions, while null/undefined means inherit. Numeric
// and custom limits intentionally keep the existing shallow-merge semantics.
const mergePlanLimits = (...limitSets) => limitSets.reduce((merged, limits) => {
  for (const [key, value] of Object.entries(limits || {})) {
    if (BOOLEAN_LIMIT_KEYS.has(key) && (value === null || value === undefined)) continue;
    merged[key] = value;
  }
  return merged;
}, {});

const resolveLimits = async (organizationId, eventId = null, client = db) => {
  const result = await client.query(`
    SELECT base_plan.limits AS base_limits,
           base_plan.plan_code AS base_plan_code,
           sub_plan.limits AS subscription_limits,
           sub_plan.plan_code AS subscription_plan_code,
           event_plan.limits AS event_limits,
           event_plan.plan_code AS event_plan_code,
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
  const effectivePlan = selectHighestPlan([
    { planCode: row.base_plan_code, limits: row.base_limits },
    { planCode: row.subscription_plan_code, limits: row.subscription_limits },
    { planCode: row.event_plan_code, limits: row.event_limits },
  ]);
  return mergePlanLimits(
    effectivePlan?.limits,
    row.organization_overrides,
    row.limits
  );
};

const hasFeatureFromLimits = (limits, featureCode) => {
  const keys = FEATURE_LIMIT_KEYS[featureCode] || [featureCode];
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(limits || {}, key)) continue;
    const value = limits[key];
    if (value === null || value === undefined) continue;
    return value === true;
  }
  return false;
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
    throw createFeatureUnavailableError(featureCode);
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  FEATURE_CODES,
  FEATURE_NOT_AVAILABLE_CODE,
  createFeatureUnavailableError,
  mergePlanLimits,
  selectHighestPlan,
  resolveLimits,
  hasFeature,
  hasFeatureFromLimits,
  requireFeature,
};
