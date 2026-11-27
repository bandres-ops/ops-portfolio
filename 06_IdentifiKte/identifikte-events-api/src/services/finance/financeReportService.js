const db = require('../../config/database');
const financeRepository = require('../../repositories/FinanceRepository');
const { getConsumedOptions } = require('../registrationCore');
const { normalizeRegistrationFormSchema } = require('../registrationFormSchema');
const { resolveEventBillingContext, resolveOrganizationBillingContext } = require('../billing/planResolutionService');
const { buildFinanceReport } = require('./financeCalculations');
const { getRecordedFees } = require('../../repositories/registrationFeeRepository');
const { buildRecordedFees } = require('./recordedFees');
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
  const report = buildFinanceReport({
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
  report.summary.platformFees = buildRecordedFees(await getRecordedFees({ eventId, organizationId }));
  return report;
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
    `SELECT o.currency
       FROM organizations o
       WHERE o.id = $1`,
    [organizationId]
  );
  report.summary.defaultCurrency = orgRes.rows[0]?.currency || 'ARS';
  report.summary.feePercent = (await resolveOrganizationBillingContext(organizationId)).feePercent;
  return report;
};
const getOrganizationExportReport = async (organizationId) => {
  const report = await getFinanceReport({ organizationId });
  const organizationResult = await db.query(
    `SELECT o.name, o.currency
       FROM organizations o
       WHERE o.id = $1`,
    [organizationId]
  );
  const organization = organizationResult.rows[0] || {};
  report.summary.defaultCurrency = organization.currency || 'ARS';
  report.summary.feePercent = (await resolveOrganizationBillingContext(organizationId)).feePercent;

  return { report, organization };
};
module.exports = {
  getFinanceReport,
  getEventFinanceReport,
  getOwnerFinanceReport,
  getOrganizationExportReport,
};
