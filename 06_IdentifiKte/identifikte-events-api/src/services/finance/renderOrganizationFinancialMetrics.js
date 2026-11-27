const { getOrganizationFeeBreakdown } = require('./financeCalculations');
const { formatCurrencyBuckets } = require('./exportFormatting');
const { moneyFormat } = require('./exportFormatting');
const { formatCurrencyForLabel } = require('./exportFormatting');
const { REPORT_COLORS } = require('./exportFormatting');
const { addBorder } = require('./exportFormatting');
const { toNumber } = require('./exportFormatting');
const renderOrganizationFinancialMetrics = ({ report, feePercent, currency, sheet }) => {
  const summary = report.summary || {};
  const {
    effectiveFeePercent,
    grossIncome,
    currencyBuckets,
    bucketsHaveMixedCurrency,
    platformDeduction,
    organizerNetIncome,
    deductionBuckets,
    netBuckets,
  } = getOrganizationFeeBreakdown(summary, feePercent);
  const metrics = [
    {
      label: 'Recaudación bruta',
      value: bucketsHaveMixedCurrency
        ? formatCurrencyBuckets(null, currency, currencyBuckets, 'totalIncome')
        : grossIncome,
      format: moneyFormat(currency),
      note: 'Cobros confirmados por moneda',
    },
    {
      label: `Deducción IdentifiKte (${effectiveFeePercent.toLocaleString('es-AR')}%)`,
      value: bucketsHaveMixedCurrency
        ? deductionBuckets
            .map((bucket) => `${formatCurrencyForLabel(bucket.amount, bucket.currency)} ${bucket.currency}`)
            .join(' · ')
        : platformDeduction,
      format: moneyFormat(currency),
      note: 'Comisión calculada por moneda',
    },
    {
      label: 'Neto para la organización',
      value: bucketsHaveMixedCurrency
        ? netBuckets
            .map((bucket) => `${formatCurrencyForLabel(bucket.amount, bucket.currency)} ${bucket.currency}`)
            .join(' · ')
        : organizerNetIncome,
      format: moneyFormat(currency),
      note: 'Bruto menos comisión, por moneda',
    },
    {
      label: 'Entradas pagadas',
      value: Number(summary.ticketsPaid ?? summary.ticketsSold ?? 0),
      format: '#,##0',
      note: 'Inscripciones cobradas',
    },
  ];
  metrics.forEach((metric, index) => {
    const startColumn = 1 + index * 2;
    for (let row = 8; row <= 11; row += 1) {
      for (let column = startColumn; column <= startColumn + 1; column += 1) {
        const cell = sheet.getCell(row, column);
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: REPORT_COLORS.navySoft } };
        addBorder(cell);
      }
    }
    sheet.mergeCells(8, startColumn, 8, startColumn + 1);
    sheet.mergeCells(9, startColumn, 10, startColumn + 1);
    sheet.mergeCells(11, startColumn, 11, startColumn + 1);
    const labelCell = sheet.getCell(8, startColumn);
    labelCell.value = metric.label;
    labelCell.font = { name: 'Aptos', size: 11, color: { argb: REPORT_COLORS.text }, bold: true };
    labelCell.alignment = { vertical: 'middle', horizontal: 'left' };
    const valueCell = sheet.getCell(9, startColumn);
    valueCell.value = metric.value == null ? '—' : metric.value;
    if (typeof metric.value === 'number') valueCell.numFmt = metric.format;
    valueCell.font = { name: 'Aptos Display', size: 18, bold: true, color: { argb: REPORT_COLORS.teal } };
    valueCell.alignment = { vertical: 'middle' };
    const noteCell = sheet.getCell(11, startColumn);
    noteCell.value = metric.note;
    noteCell.font = { name: 'Aptos', size: 9, color: { argb: REPORT_COLORS.muted } };
  });
  [8, 9, 10, 11].forEach((row, index) => {
    sheet.getRow(row).height = index === 2 ? 28 : 18;
  });

  sheet.mergeCells('A13:I13');
  sheet.getCell('A13').value = bucketsHaveMixedCurrency
    ? `Liquidación estimada por moneda · ${currencyBuckets
        .map(
          (bucket) =>
            `${formatCurrencyForLabel(bucket.totalIncome, bucket.currency)} ${
              bucket.currency
            } − ${formatCurrencyForLabel(
              (toNumber(bucket.totalIncome) * effectiveFeePercent) / 100,
              bucket.currency
            )} ${bucket.currency} = ${formatCurrencyForLabel(
              toNumber(bucket.totalIncome) * (1 - effectiveFeePercent / 100),
              bucket.currency
            )} ${bucket.currency}`
        )
        .join(' · ')}`
    : `Liquidación estimada · Recaudación bruta ${formatCurrencyForLabel(
        grossIncome,
        currency
      )} − comisión IdentifiKte (${effectiveFeePercent.toLocaleString('es-AR')}%) ${formatCurrencyForLabel(
        platformDeduction,
        currency
      )} = neto ${formatCurrencyForLabel(organizerNetIncome, currency)}`;
  sheet.getCell('A13').font = { name: 'Aptos', size: 10, bold: true, color: { argb: REPORT_COLORS.success } };
  sheet.getCell('A13').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'E7F8F2' } };
  sheet.getCell('A13').alignment = { vertical: 'middle' };
  addBorder(sheet.getCell('A13'));
  sheet.getRow(13).height = 24;
};
module.exports = { renderOrganizationFinancialMetrics };
