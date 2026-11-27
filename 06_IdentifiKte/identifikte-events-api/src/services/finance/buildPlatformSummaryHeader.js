const { styleWorkbookSheet } = require('./platformWorkbookFormatting');
const { fillRange } = require('./platformWorkbookFormatting');
const { XLSX_COLORS } = require('./platformWorkbookFormatting');
const fs = require('fs');
const { PLATFORM_LOGO_PATH } = require('./exportBranding');
const { styleCell } = require('./platformWorkbookFormatting');
const { xlsxDate } = require('./platformWorkbookFormatting');
const buildPlatformSummaryHeader = ({ workbook, report }) => {
  const summary = workbook.addWorksheet('Resumen');
  styleWorkbookSheet(summary);
  summary.columns = Array.from({ length: 14 }, (_, index) => ({
    width: index === 0 ? 4 : index === 13 ? 4 : 15,
  }));
  for (let row = 1; row <= 38; row += 1)
    for (let col = 1; col <= 14; col += 1)
      fillRange(summary, `${String.fromCharCode(64 + col)}${row}`, XLSX_COLORS.background);
  if (fs.existsSync(PLATFORM_LOGO_PATH)) {
    const logoId = workbook.addImage({ filename: PLATFORM_LOGO_PATH, extension: 'png' });
    summary.addImage(logoId, { tl: { col: 1.1, row: 1.1 }, ext: { width: 216, height: 54 } });
  }
  summary.mergeCells('E2:M3');
  summary.getCell('E2').value = 'Reporte de IdentifiKte';
  styleCell(summary.getCell('E2'), {
    fill: XLSX_COLORS.background,
    font: { size: 28, bold: true },
    alignment: { vertical: 'bottom' },
  });
  summary.mergeCells('E4:M4');
  summary.getCell('E4').value = `Últimos ${report.period.months} meses · actualizado el ${xlsxDate(
    new Date()
  )}`;
  styleCell(summary.getCell('E4'), {
    fill: XLSX_COLORS.background,
    font: { size: 12, color: { argb: XLSX_COLORS.muted } },
  });
  summary.mergeCells('E5:M5');
  summary.getCell('E5').value = 'Preparado para: Superadministración';
  styleCell(summary.getCell('E5'), {
    fill: XLSX_COLORS.background,
    font: { size: 12, bold: true, color: { argb: XLSX_COLORS.primary } },
  });
  return { summary };
};
module.exports = { buildPlatformSummaryHeader };
