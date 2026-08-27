const { flattenPredicates } = require('./automationConditions');
const { AppError } = require('../middleware/errorHandler');

const positiveEnv = (name, fallback) => {
  const value = Number.parseInt(process.env[name], 10);
  return Number.isInteger(value) && value > 0 ? value : fallback;
};

const getOrganizationAutomationLimits = () => Object.freeze({
  maxRules: positiveEnv('MAX_ORGANIZATION_AUTOMATION_RULES', 100),
  maxEventIds: positiveEnv('MAX_ORGANIZATION_AUTOMATION_EVENT_IDS', 50),
});

const countEventFilterIds = (conditionTree) => new Set(
  flattenPredicates(conditionTree || { type: 'group', children: [] })
    .filter((condition) => condition.field === 'event.id' && ['EQ', 'IN'].includes(condition.operator))
    .flatMap((condition) => Array.isArray(condition.value) ? condition.value : [condition.value])
    .filter(Boolean).map(String)
).size;

const assertOrganizationAutomationLimits = async (client, organizationId, conditionTree, { isUpdate = false } = {}) => {
  const limits = getOrganizationAutomationLimits();
  if (countEventFilterIds(conditionTree) > limits.maxEventIds) {
    throw new AppError(`Una regla organizacional puede seleccionar como máximo ${limits.maxEventIds} eventos`, 400, 'ORGANIZATION_EVENT_FILTER_LIMIT_EXCEEDED');
  }
  if (!isUpdate) {
    const result = await client.query("SELECT COUNT(*)::int AS count FROM automation_rules WHERE organization_id = $1 AND scope = 'ORGANIZATION' AND deleted_at IS NULL", [organizationId]);
    if (Number(result.rows[0]?.count || 0) >= limits.maxRules) {
      throw new AppError(`La organización alcanzó el límite de ${limits.maxRules} automatizaciones organizacionales`, 409, 'ORGANIZATION_AUTOMATION_LIMIT_EXCEEDED');
    }
  }
  return limits;
};

module.exports = { getOrganizationAutomationLimits, countEventFilterIds, assertOrganizationAutomationLimits };
