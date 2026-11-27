const { styleWorkbookSheet } = require('./platformWorkbookFormatting');
const { styleCell } = require('./platformWorkbookFormatting');
const { XLSX_COLORS } = require('./platformWorkbookFormatting');
const { xlsxDate } = require('./platformWorkbookFormatting');
const { xlsxCurrency } = require('./platformWorkbookFormatting');
const addPlatformAttentionSheet = ({ workbook, report }) => {
  const attention = workbook.addWorksheet('Atención');
  styleWorkbookSheet(attention);
  attention.columns = [
    { width: 18 },
    { width: 28 },
    { width: 18 },
    { width: 19 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
  ];
  attention.mergeCells('A1:G2');
  attention.getCell('A1').value = 'Atención financiera';
  styleCell(attention.getCell('A1'), {
    fill: XLSX_COLORS.background,
    font: { size: 20, bold: true, color: { argb: XLSX_COLORS.warning } },
  });
  attention.addRow(['Tipo', 'Organización', 'Plan', 'Monto', 'Moneda', 'Estado', 'Fecha']);
  attention
    .getRow(3)
    .eachCell((cell) =>
      styleCell(cell, { fill: 'FF173447', font: { bold: true }, alignment: { horizontal: 'center' } })
    );
  (report.alertDetails || []).forEach((item, index) => {
    const row = attention.addRow([
      item.type,
      item.orgName,
      item.planName,
      item.amount,
      item.currency || (item.currencyUnavailable ? 'UNKNOWN' : ''),
      item.status,
      xlsxDate(item.effectiveAt),
    ]);
    row.eachCell((cell) => styleCell(cell, { fill: index % 2 ? 'FF0B1A23' : XLSX_COLORS.surface }));
    if (item.currency && !item.currencyUnavailable) row.getCell(4).numFmt = xlsxCurrency(item.currency);
  });
  if (attention.rowCount > 3) attention.autoFilter = { from: 'A3', to: `G${attention.rowCount}` };
};
module.exports = { addPlatformAttentionSheet };
