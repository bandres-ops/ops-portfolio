const { getSaasMrrBreakdown } = require('../billing/saasMrrService');
const { loadPlatformFinanceRows } = require('../../repositories/PlatformFinanceRepository');
const { buildPlatformFinanceReport } = require('./financeCalculations');
const { getRecordedFees } = require('../../repositories/registrationFeeRepository');
const { buildPlatformCommissions } = require('./platformCommissions');
const buildSuperadminPlatformDashboard = async (query = {}) => {
  const periodMonths = Number(query.period || 12);
  const periodEnd = new Date();
  const periodStart = new Date(
    Date.UTC(periodEnd.getUTCFullYear(), periodEnd.getUTCMonth() - (periodMonths - 1), 1)
  );
  const previousStart = new Date(periodStart);
  previousStart.setUTCMonth(previousStart.getUTCMonth() - periodMonths);

  const [rows, saasMrr, commissionRows] = await Promise.all([
    loadPlatformFinanceRows(query, { periodStart, periodEnd, previousStart }),
    getSaasMrrBreakdown({ organizationId: query.organizationId, search: query.search }),
    getRecordedFees({ organizationId: query.organizationId, search: query.search, periodStart: previousStart, periodEnd, excludeSystemOrganization: true }),
  ]);
  const report = buildPlatformFinanceReport({
    ...rows,
    saasMrr,
    periodMonths,
    periodStart,
    periodEnd,
    previousStart,
  });
  report.commissions = buildPlatformCommissions(commissionRows, periodStart);
  const organizationCommissions = new Map(report.commissions.organizations.map((item) => [item.orgId, item]));
  report.organizations = report.organizations.map((organization) => ({ ...organization,
    commissionEarned: organizationCommissions.get(organization.orgId)?.earned,
    commissionReceivable: organizationCommissions.get(organization.orgId)?.receivable,
  }));
  return report;
};
module.exports = { buildSuperadminPlatformDashboard };
