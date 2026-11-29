const { buildPlatformSummaryHeader } = require('./buildPlatformSummaryHeader');
const { renderPlatformMetricCards } = require('./renderPlatformMetricCards');
const { renderPlatformSummaryNotes } = require('./renderPlatformSummaryNotes');
const { addPlatformOrganizationsSheet } = require('./addPlatformOrganizationsSheet');
const { addPlatformMonthlySheet } = require('./addPlatformMonthlySheet');
const { addPlatformAttentionSheet } = require('./addPlatformAttentionSheet');
const ExcelJS = require('exceljs');
const { addPlatformCommissionsSheet } = require('./addPlatformCommissionsSheet');

const buildPlatformReportWorkbook = (report) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'IdentifiKte';
  workbook.company = 'IdentifiKte';
  workbook.subject = 'Reporte operativo y comercial de plataforma';
  workbook.created = new Date();
  const { summary } = buildPlatformSummaryHeader({ workbook, report });
  renderPlatformMetricCards({ report, summary });
  renderPlatformSummaryNotes({ summary });

  addPlatformOrganizationsSheet({ workbook, report });

  addPlatformMonthlySheet({ workbook, report });

  addPlatformAttentionSheet({ workbook, report });
  addPlatformCommissionsSheet({ workbook, report });
  return workbook;
};
module.exports = { buildPlatformReportWorkbook };
