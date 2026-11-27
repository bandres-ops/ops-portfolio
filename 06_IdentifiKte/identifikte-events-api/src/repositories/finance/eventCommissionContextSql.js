const { currentOrganizationPlanJoins } = require('../../services/billing/currentPlanSql');

const eventCommissionContextSql = `commission_context AS (
  SELECT e.id AS event_id, o.id AS organization_id, o.name AS organization_name,
    CASE WHEN configured_rate.value ~ '^[0-9]+([.][0-9]+)?$'
      THEN configured_rate.value::numeric END AS current_fee_percent
  FROM events e JOIN organizations o ON o.id=e.organization_id
  ${currentOrganizationPlanJoins}
  LEFT JOIN plans sub_plan ON sub_plan.id=sub.plan_id
  LEFT JOIN LATERAL (
    SELECT ent.plan_code FROM event_entitlements ent
    WHERE ent.event_id=e.id AND ent.organization_id=o.id AND ent.status='active'
    ORDER BY ent.created_at DESC LIMIT 1
  ) entitlement ON TRUE
  LEFT JOIN plans ent_plan ON ent_plan.plan_code=entitlement.plan_code
  LEFT JOIN LATERAL (
    SELECT candidate.limits FROM (VALUES
      (base_plan.plan_code,base_plan.limits,1), (sub_plan.plan_code,sub_plan.limits,2),
      (ent_plan.plan_code,ent_plan.limits,3)
    ) candidate(code,limits,priority)
    WHERE candidate.limits IS NOT NULL
    ORDER BY CASE candidate.code WHEN 'enterprise' THEN 3 WHEN 'pro' THEN 2
      WHEN 'professional' THEN 2 WHEN 'legacy_pro' THEN 2 WHEN 'standard' THEN 1
      WHEN 'starter' THEN 1 ELSE 0 END DESC, candidate.priority LIMIT 1
  ) selected_plan ON TRUE
  LEFT JOIN LATERAL (SELECT CASE WHEN o.plan_overrides ? 'marketplace_fee_percent'
    THEN o.plan_overrides->>'marketplace_fee_percent' ELSE selected_plan.limits->>'marketplace_fee_percent' END AS value) configured_rate ON TRUE
  WHERE ($1::uuid IS NULL OR e.id=$1) AND ($2::uuid IS NULL OR o.id=$2)
)`;
module.exports = { eventCommissionContextSql };
