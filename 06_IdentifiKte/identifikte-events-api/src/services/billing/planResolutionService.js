const db = require('../../config/database');
const { mergePlanLimits } = require('./featureEntitlementService');

const CANONICAL_PLAN_ALIASES = Object.freeze({
  standard: new Set(['standard', 'starter']),
  pro: new Set(['pro', 'professional', 'legacy_pro']),
  enterprise: new Set(['enterprise']),
});

const normalizePlanCode = (value) => {
  const normalized = String(value || '').trim().toLowerCase();
  return Object.entries(CANONICAL_PLAN_ALIASES)
    .find(([, aliases]) => aliases.has(normalized))?.[0] || normalized || null;
};

/**
 * Resuelve el contexto de facturación y plan para un evento específico.
 * 
 * Precedencia (de mayor a menor):
 * 1. event_entitlements (Ej: Pro Event o Enterprise Custom para ese evento)
 * 2. subscriptions (Suscripción activa de la organización)
 * 3. plans (Plan base asignado a la organización)
 * 
 * @param {string} eventId - UUID del evento
 * @returns {Promise<Object>} Contexto comercial efectivo
 */
async function resolveEventBillingContext(eventId) {
  // 1. Obtener datos del evento, la org y el plan base / suscripción
  // Combinamos la consulta para obtener todo en una ida a DB
  const query = `
    SELECT 
      e.id as event_id,
      o.id as org_id,
      o.plan_overrides as org_plan_overrides,
      base_plan.plan_code as base_plan_code,
      base_plan.billing_mode as base_billing_mode,
      base_plan.allows_free_events as base_allows_free_events,
      base_plan.limits as base_limits,
      sub_plan.plan_code as sub_plan_code,
      sub_plan.billing_mode as sub_billing_mode,
      sub_plan.allows_free_events as sub_allows_free_events,
      sub_plan.limits as sub_limits,
      ent_plan.plan_code as ent_plan_code,
      ent_plan.billing_mode as ent_billing_mode,
      ent_plan.allows_free_events as ent_allows_free_events,
      ent_plan.limits as ent_limits
    FROM events_base e
    -- Billing belongs to the event's tenant. admin_id is the historical
    -- person/creator reference and must not determine the organization's plan.
    JOIN organizations o ON e.organization_id = o.id
    JOIN plans base_plan ON o.active_plan_id = base_plan.id
    LEFT JOIN subscriptions sub ON sub.organization_id = o.id AND sub.status = 'active'
    LEFT JOIN plans sub_plan ON sub.plan_id = sub_plan.id
    LEFT JOIN event_entitlements ent ON ent.event_id = e.id
      AND ent.organization_id = e.organization_id
      AND ent.status = 'active'
    LEFT JOIN plans ent_plan ON ent.plan_code = ent_plan.plan_code
    WHERE e.id = $1
    ORDER BY ent.created_at DESC -- en caso de multiples, tomamos el más reciente
    LIMIT 1;
  `;

  const { rows } = await db.query(query, [eventId]);
  if (!rows || rows.length === 0) {
    throw new Error('Event or Organization not found for billing resolution');
  }

  const row = rows[0];

  let effectivePlanCode = row.base_plan_code;
  let effectiveBillingMode = row.base_billing_mode;
  let effectiveAllowsFreeEvents = row.base_allows_free_events;
  let effectiveLimits = mergePlanLimits(row.base_limits);

  // Override con Suscripción (si existe)
  if (row.sub_plan_code) {
    effectivePlanCode = row.sub_plan_code;
    effectiveBillingMode = row.sub_billing_mode;
    effectiveAllowsFreeEvents = row.sub_allows_free_events;
    effectiveLimits = mergePlanLimits(effectiveLimits, row.sub_limits);
  }

  // Override con Entitlement por Evento (si existe)
  if (row.ent_plan_code) {
    effectivePlanCode = row.ent_plan_code;
    effectiveBillingMode = row.ent_billing_mode;
    effectiveAllowsFreeEvents = row.ent_allows_free_events;
    effectiveLimits = mergePlanLimits(effectiveLimits, row.ent_limits);
  }

  // Fallbacks de seguridad
  effectiveLimits = mergePlanLimits(effectiveLimits, row.org_plan_overrides);
  effectiveAllowsFreeEvents = effectiveLimits.allows_free_events ?? effectiveAllowsFreeEvents;
  const feeValue = effectiveLimits.marketplace_fee_percent;
  const feePercent = feeValue === null || feeValue === undefined ? null : parseFloat(feeValue);

  return {
    planCode: normalizePlanCode(effectivePlanCode),
    billingMode: effectiveBillingMode,
    feePercent: feePercent,
    allowsFreeEvents: !!effectiveAllowsFreeEvents,
    limits: effectiveLimits
  };
}

/**
 * Resuelve el contexto de facturación base de una organización (sin entitlements de eventos específicos)
 * 
 * @param {string} organizationId - UUID de la organización
 * @returns {Promise<Object>} Contexto comercial efectivo
 */
async function resolveOrganizationBillingContext(organizationId) {
  const query = `
    SELECT 
      o.plan_overrides as org_plan_overrides,
      base_plan.plan_code as base_plan_code,
      base_plan.billing_mode as base_billing_mode,
      base_plan.allows_free_events as base_allows_free_events,
      base_plan.limits as base_limits,
      sub_plan.plan_code as sub_plan_code,
      sub_plan.billing_mode as sub_billing_mode,
      sub_plan.allows_free_events as sub_allows_free_events,
      sub_plan.limits as sub_limits
    FROM organizations o
    JOIN plans base_plan ON o.active_plan_id = base_plan.id
    LEFT JOIN subscriptions sub ON sub.organization_id = o.id AND sub.status = 'active'
    LEFT JOIN plans sub_plan ON sub.plan_id = sub_plan.id
    WHERE o.id = $1
  `;

  const { rows } = await db.query(query, [organizationId]);
  if (!rows || rows.length === 0) {
    throw new Error('Organization not found for billing resolution');
  }

  const row = rows[0];

  let effectivePlanCode = row.base_plan_code;
  let effectiveBillingMode = row.base_billing_mode;
  let effectiveAllowsFreeEvents = row.base_allows_free_events;
  let effectiveLimits = mergePlanLimits(row.base_limits);

  if (row.sub_plan_code) {
    effectivePlanCode = row.sub_plan_code;
    effectiveBillingMode = row.sub_billing_mode;
    effectiveAllowsFreeEvents = row.sub_allows_free_events;
    effectiveLimits = mergePlanLimits(effectiveLimits, row.sub_limits);
  }

  effectiveLimits = mergePlanLimits(effectiveLimits, row.org_plan_overrides);
  effectiveAllowsFreeEvents = effectiveLimits.allows_free_events ?? effectiveAllowsFreeEvents;
  const feeValue = effectiveLimits.marketplace_fee_percent;
  const feePercent = feeValue === null || feeValue === undefined ? null : parseFloat(feeValue);

  return {
    planCode: normalizePlanCode(effectivePlanCode),
    billingMode: effectiveBillingMode,
    feePercent: feePercent,
    allowsFreeEvents: !!effectiveAllowsFreeEvents,
    limits: effectiveLimits
  };
}

module.exports = {
  resolveEventBillingContext,
  resolveOrganizationBillingContext,
  normalizePlanCode
};
