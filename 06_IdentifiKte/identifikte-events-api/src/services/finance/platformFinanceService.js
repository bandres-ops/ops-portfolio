const { getSaasMrrBreakdown } = require('../billing/saasMrrService');
const { loadPlatformFinanceRows } = require('../../repositories/PlatformFinanceRepository');
const { buildPlatformFinanceReport } = require('./financeCalculations');
const buildSuperadminPlatformDashboard = async (query = {}) => {
  const periodMonths = Number(query.period || 12);
  const periodEnd = new Date();
  const periodStart = new Date(
    Date.UTC(periodEnd.getUTCFullYear(), periodEnd.getUTCMonth() - (periodMonths - 1), 1)
  );
  const previousStart = new Date(periodStart);
  previousStart.setUTCMonth(previousStart.getUTCMonth() - periodMonths);

  const [rows, saasMrr] = await Promise.all([
    loadPlatformFinanceRows(query, { periodStart, periodEnd, previousStart }),
    getSaasMrrBreakdown({ organizationId: query.organizationId, search: query.search }),
  ]);
  return buildPlatformFinanceReport({
    ...rows,
    saasMrr,
    periodMonths,
    periodStart,
    periodEnd,
    previousStart,
  });
};
module.exports = { buildSuperadminPlatformDashboard };
