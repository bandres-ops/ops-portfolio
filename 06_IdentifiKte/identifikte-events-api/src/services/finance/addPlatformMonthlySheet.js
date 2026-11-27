const { styleWorkbookSheet } = require('./platformWorkbookFormatting');
const { styleCell } = require('./platformWorkbookFormatting');
const { XLSX_COLORS } = require('./platformWorkbookFormatting');
const { xlsxMonth } = require('./platformWorkbookFormatting');
const { xlsxCurrency } = require('./platformWorkbookFormatting');
const addPlatformMonthlySheet = ({ workbook, report }) => {
  const monthly = workbook.addWorksheet('Mensual');
  styleWorkbookSheet(monthly);
  monthly.columns = [{ width: 20 }, { width: 14 }, { width: 24 }, { width: 24 }];
  monthly.mergeCells('A1:D2');
  monthly.getCell('A1').value = 'Evolución mensual';
  styleCell(monthly.getCell('A1'), {
    fill: XLSX_COLORS.background,
    font: { size: 20, bold: true, color: { argb: XLSX_COLORS.primary } },
  });
  monthly.addRow(['Mes', 'Moneda', 'Comisiones confirmadas', 'Volumen vendedor']);
  monthly
    .getRow(3)
    .eachCell((cell) =>
      styleCell(cell, { fill: 'FF173447', font: { bold: true }, alignment: { horizontal: 'center' } })
    );
  (report.monthly || [])
    .flatMap((item) => (item.currency ? [item] : item.totalsByCurrency || []))
    .forEach((item, index) => {
      const month =
        item.month || report.monthly?.find((candidate) => candidate.currency === item.currency)?.month;
      const row = monthly.addRow([
        xlsxMonth(month),
        item.currency,
        item.commissions ?? 0,
        item.volume ?? item.amount ?? 0,
      ]);
      row.eachCell((cell) => styleCell(cell, { fill: index % 2 ? 'FF0B1A23' : XLSX_COLORS.surface }));
      row.getCell(3).numFmt = xlsxCurrency(item.currency || 'ARS');
      row.getCell(4).numFmt = xlsxCurrency(item.currency || 'ARS');
    });
  if (monthly.rowCount > 3) monthly.autoFilter = { from: 'A3', to: `D${monthly.rowCount}` };
};
module.exports = { addPlatformMonthlySheet };
