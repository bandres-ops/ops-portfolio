const { flattenPredicates } = require('./automationConditions');

const eventIdsForRule = (rule) => {
  const ids = flattenPredicates(rule.condition_tree || rule.conditionTree || { type: 'group', children: [] })
    .filter((condition) => condition.field === 'event.id' && ['EQ', 'IN'].includes(condition.operator))
    .flatMap((condition) => Array.isArray(condition.value) ? condition.value : [condition.value])
    .filter(Boolean).map(String);
  return [...new Set(ids)];
};

const actionTypes = (rule) => {
  const plan = Array.isArray(rule.execution_plan) ? rule.execution_plan : [];
  const types = plan.flatMap((step) => step.type === 'DELAY' ? [] : [step.action?.type]).filter(Boolean);
  return types.length ? types : [rule.action_type].filter(Boolean);
};

const listOrganizationOverlapWarnings = async (client, { organizationId, ruleId = null }) => {
  const organizationResult = await client.query(`SELECT id, name, scope, event_id, trigger_type, action_type, execution_plan, condition_tree, enabled FROM automation_rules WHERE organization_id = $1 AND scope = 'ORGANIZATION' AND deleted_at IS NULL`, [organizationId]);
  const organizationRules = organizationResult.rows.filter((rule) => !ruleId || rule.id === ruleId);
  const triggerTypes = [...new Set(organizationRules.map((rule) => rule.trigger_type).filter(Boolean))];
  if (!triggerTypes.length) return [];
  const eventResult = await client.query(`SELECT id, name, scope, event_id, trigger_type, action_type, execution_plan, condition_tree, enabled FROM automation_rules WHERE organization_id = $1 AND scope = 'EVENT' AND deleted_at IS NULL AND trigger_type = ANY($2::text[])`, [organizationId, triggerTypes]);
  const rules = [...organizationResult.rows, ...eventResult.rows];
  const selected = ruleId ? organizationRules.filter((rule) => rule.id === ruleId) : organizationRules;
  const warnings = [];
  for (const orgRule of selected.filter((rule) => rule.scope === 'ORGANIZATION' || rule.event_id == null)) {
    if (!orgRule.enabled) continue;
    const orgEventIds = eventIdsForRule(orgRule);
    for (const candidate of rules.filter((rule) => rule.id !== orgRule.id && rule.enabled && rule.trigger_type === orgRule.trigger_type)) {
      const candidateIsOrganization = candidate.scope === 'ORGANIZATION' || candidate.event_id == null;
      const covered = candidateIsOrganization || orgEventIds.length === 0 || orgEventIds.includes(String(candidate.event_id));
      if (!covered) continue;
      const sharedAction = actionTypes(orgRule).some((type) => actionTypes(candidate).includes(type));
      warnings.push({ level: sharedAction ? 'WARNING' : 'INFO', ruleId: orgRule.id, relatedRuleId: candidate.id, relatedRuleName: candidate.name, message: sharedAction ? 'Ambas reglas pueden ejecutar una acción similar para el mismo disparador.' : 'Ambas reglas pueden ejecutarse para el mismo disparador.' });
    }
  }
  return warnings;
};

module.exports = { eventIdsForRule, listOrganizationOverlapWarnings };
