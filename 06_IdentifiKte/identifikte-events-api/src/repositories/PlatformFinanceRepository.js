const { queryFinanceResult } = require('./finance/queryFinanceResult');
const { queryCountsResult } = require('./finance/queryCountsResult');
const { queryMonthlyResult } = require('./finance/queryMonthlyResult');
const { queryPlanResult } = require('./finance/queryPlanResult');
const { queryAlertsResult } = require('./finance/queryAlertsResult');
const { queryOrganizationsResult } = require('./finance/queryOrganizationsResult');
const { queryAlertDetailsResult } = require('./finance/queryAlertDetailsResult');

const loadPlatformFinanceRows = async (query, { periodStart, periodEnd, previousStart }) => {
  const params = [periodStart, periodEnd, previousStart];
  const organizationConditions = [
    'o.deleted_at IS NULL',
    "o.name <> 'Default Organization'",
    '$1::timestamp IS NOT NULL',
    '$2::timestamp IS NOT NULL',
    '$3::timestamp IS NOT NULL',
  ];
  if (query.organizationId) {
    params.push(query.organizationId);
    organizationConditions.push(`o.id = $${params.length}`);
  }
  if (query.search) {
    params.push(`%${query.search}%`);
    organizationConditions.push(`o.name ILIKE $${params.length}`);
  }
  const organizationWhere = organizationConditions.join(' AND ');
  const confirmedMarketplaceFee = (alias = 'provider_fee') => `(
      ${alias}.provider_status = 'approved' AND ${alias}.discrepancies = '[]'::jsonb
      AND ${alias}.marketplace_fee_confirmed IS NOT NULL
      AND (${alias}.marketplace_fee_status = 'confirmed'
        OR (${alias}.marketplace_fee_status IN ('partially_reversed','reversed') AND ${alias}.marketplace_fee_reversed IS NOT NULL))
    )`;

  const [
    financeResult,
    countsResult,
    monthlyResult,
    planResult,
    alertsResult,
    organizationsResult,
    alertDetailsResult,
  ] = await Promise.all([
    queryFinanceResult({ confirmedMarketplaceFee, organizationWhere, params }),
    queryCountsResult({ organizationWhere, params }),
    queryMonthlyResult({ confirmedMarketplaceFee, organizationWhere, params }),
    queryPlanResult({ organizationWhere, params }),
    queryAlertsResult({ organizationWhere, params }),
    queryOrganizationsResult({ confirmedMarketplaceFee, organizationWhere, params, query }),
    queryAlertDetailsResult({ organizationWhere, params }),
  ]);

  return {
    financeResult,
    countsResult,
    monthlyResult,
    planResult,
    alertsResult,
    organizationsResult,
    alertDetailsResult,
  };
};
module.exports = { loadPlatformFinanceRows };
