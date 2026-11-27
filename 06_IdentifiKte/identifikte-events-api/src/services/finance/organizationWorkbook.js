const { buildOrganizationWorkbookHeader } = require('./buildOrganizationWorkbookHeader');
const { renderOrganizationFinancialMetrics } = require('./renderOrganizationFinancialMetrics');
const { renderOrganizationMonthlyTable } = require('./renderOrganizationMonthlyTable');
const { renderOrganizationEventTable } = require('./renderOrganizationEventTable');
const ExcelJS = require('exceljs');

const buildOrganizationFinanceWorkbook = async (
  report,
  { organizationName = 'Tu organización', currency = 'ARS', logoPath = null, feePercent = 0 } = {}
) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'IdentifiKte';
  workbook.created = new Date();

  const { sheet } = buildOrganizationWorkbookHeader({ workbook, organizationName, logoPath });

  renderOrganizationFinancialMetrics({ report, feePercent, currency, sheet });

  const { monthlyRows } = renderOrganizationMonthlyTable({ sheet, report, currency });

  renderOrganizationEventTable({ monthlyRows, sheet, report, currency });
  return workbook;
};
module.exports = { buildOrganizationFinanceWorkbook };
