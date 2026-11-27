const db = require('../../config/database');
const financeRepository = require('../../repositories/FinanceRepository');
const { getConsumedOptions } = require('../registrationCore');
const { normalizeRegistrationFormSchema } = require('../registrationFormSchema');
const { resolveEventBillingContext } = require('../billing/planResolutionService');
const { buildFinanceReport, toNumber } = require('./financeCalculations');
const getFinanceReport = async ({ eventId = null, organizationId = null } = {}) => {
  const summaryResultRows = await financeRepository.getSummaryMetrics(eventId, organizationId);
  const monthlyResultRows = await financeRepository.getMonthlyMetrics(eventId, organizationId);
  const dailyResultRows = await financeRepository.getDailyMetrics(eventId, organizationId);
  const addonTimelineRows = await financeRepository.getAddonTimelineRecords(eventId, organizationId);
  const recentMovementRows = await financeRepository.getRecentMovements(eventId, organizationId);
  const eventsResultRows = await financeRepository.getEventMetrics(eventId, organizationId);
  const categoriesResultRows = await financeRepository.getCategoryMetrics(eventId, organizationId);

  const projectedResultRows = await financeRepository.getProjectedMetrics(eventId, organizationId);
  const consumedByRow = new Map();
  for (const row of projectedResultRows) {
    try {
      normalizeRegistrationFormSchema(row.registration_form_schema);
      consumedByRow.set(row, await getConsumedOptions(db, row.event_id));
    } catch {
      /* Preserve unavailable/invalid add-on data without inventing amounts. */
    }
  }
  return buildFinanceReport({
    eventId,
    organizationId,
    summaryResultRows,
    monthlyResultRows,
    dailyResultRows,
    addonTimelineRows,
    recentMovementRows,
    eventsResultRows,
    categoriesResultRows,
    projectedResultRows,
    consumedByRow,
  });
};
const getEventFinanceReport = async (eventId) => {
  const report = await getFinanceReport({ eventId });
  const orgRes = await db.query(
    `SELECT o.currency
       FROM organizations o
       JOIN events e ON e.organization_id = o.id
       WHERE e.id = $1`,
    [eventId]
  );
  const billingContext = await resolveEventBillingContext(eventId);
  report.summary.defaultCurrency = orgRes.rows[0]?.currency || 'ARS';
  report.summary.feePercent = billingContext.feePercent;

  return report;
};
const getOwnerFinanceReport = async (organizationId) => {
  const report = await getFinanceReport({ organizationId });
  const orgRes = await db.query(
    `SELECT o.currency, (p.limits->>'marketplace_fee_percent')::numeric AS fee_percent
       FROM organizations o
       LEFT JOIN plans p ON o.active_plan_id = p.id
       WHERE o.id = $1`,
    [organizationId]
  );
  report.summary.defaultCurrency = orgRes.rows[0]?.currency || 'ARS';
  report.summary.feePercent = orgRes.rows[0]?.fee_percent == null ? null : Number(orgRes.rows[0].fee_percent);
  return report;
};
const getOrganizationExportReport = async (organizationId) => {
  const report = await getFinanceReport({ organizationId });
  const organizationResult = await db.query(
    `SELECT o.name, o.currency,
        (p.limits->>'marketplace_fee_percent')::numeric AS fee_percent
       FROM organizations o
       LEFT JOIN plans p ON p.id = o.active_plan_id
       WHERE o.id = $1`,
    [organizationId]
  );
  const organization = organizationResult.rows[0] || {};
  report.summary.defaultCurrency = organization.currency || 'ARS';
  report.summary.feePercent = organization.fee_percent == null ? null : toNumber(organization.fee_percent);

  return { report, organization };
};
module.exports = {
  getFinanceReport,
  getEventFinanceReport,
  getOwnerFinanceReport,
  getOrganizationExportReport,
};
