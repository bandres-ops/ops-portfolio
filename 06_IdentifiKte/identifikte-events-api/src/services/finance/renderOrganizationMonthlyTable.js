const { REPORT_COLORS } = require('./exportFormatting');
const { addBorder } = require('./exportFormatting');
const { normalizeMonthLabel } = require('./exportFormatting');
const { moneyFormat } = require('./exportFormatting');
const renderOrganizationMonthlyTable = ({ sheet, report, currency }) => {
  sheet.mergeCells('A15:I15');
  sheet.getCell('A15').value = 'Evolución mensual';
  sheet.getCell('A15').font = {
    name: 'Aptos Display',
    size: 15,
    bold: true,
    color: { argb: REPORT_COLORS.navy },
  };
  const monthlyHeader = sheet.getRow(16);
  [
    'Mes',
    'Moneda',
    'Recaudación',
    'Pendiente de cobro',
    'Entradas vendidas',
    'Entradas pendientes',
    'Reembolsos',
    'Adicionales',
    'Saldo acumulado',
  ].forEach((label, index) => {
    const cell = monthlyHeader.getCell(index + 1);
    cell.value = label;
    cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: REPORT_COLORS.text } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: REPORT_COLORS.navySoft } };
    cell.alignment = { vertical: 'middle' };
    addBorder(cell);
  });
  monthlyHeader.height = 24;
  const monthlyRows = (report.monthly || []).slice(-12).flatMap((row) =>
    row.totalsByCurrency?.length
      ? row.totalsByCurrency.map((bucket) => ({ row, bucket }))
      : [
          {
            row,
            bucket: {
              currency: row.currency || currency,
              income: row.income,
              pendingCollection: row.pendingCollection,
              refundedAmount: row.refundedAmount,
              addonsIncome: row.addonsIncome,
              netMovement: row.netMovement,
            },
          },
        ]
  );
  monthlyRows.forEach(({ row, bucket }, index) => {
    const excelRow = sheet.getRow(17 + index);
    const values = [
      row.label || normalizeMonthLabel(row.month),
      bucket.currency,
      bucket.income ?? 0,
      bucket.pendingCollection ?? 0,
      Number(row.ticketsSold || 0),
      Number(row.ticketsPending || 0),
      bucket.refundedAmount ?? 0,
      bucket.addonsIncome ?? 0,
      bucket.netMovement ?? 0,
    ];
    values.forEach((value, col) => {
      const cell = excelRow.getCell(col + 1);
      cell.value = value;
      cell.font = { name: 'Aptos', size: 10, color: { argb: '173547' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: index % 2 ? REPORT_COLORS.surfaceAlt : REPORT_COLORS.surface },
      };
      cell.alignment = { vertical: 'middle', horizontal: col === 0 ? 'left' : 'right' };
      if ([2, 3, 6, 7, 8].includes(col)) cell.numFmt = moneyFormat(bucket.currency || currency);
      if ([4, 5].includes(col)) cell.numFmt = '#,##0';
      addBorder(cell);
    });
  });
  return { monthlyRows };
};
module.exports = { renderOrganizationMonthlyTable };
