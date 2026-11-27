const { platformMetricDisplay } = require('./platformMetricDisplay');
const { XLSX_COLORS } = require('./platformWorkbookFormatting');
const { styleCell } = require('./platformWorkbookFormatting');
const renderPlatformMetricCards = ({ report, summary }) => {
  const metricCards = [
    [
      'B8:D11',
      'MRR verificable',
      report.metrics.mrr,
      null,
      `Renovaciones pagadas · ${report.metrics.mrr.unverifiedSubscriptions} sin comprobante · ${report.metrics.mrr.expiredSubscriptions} vencidas`,
    ],
    [
      'E8:G11',
      report.commissions ? 'Comisiones generadas · todos los medios' : 'Comisiones confirmadas',
      report.commissions?.earned || report.metrics.commissionsCollected,
      null,
      report.commissions ? 'Incluye estimaciones históricas identificadas; no equivale a cobro' : 'Conciliadas con MP; no implica liquidación',
    ],
    [
      'H8:J11',
      'Volumen de clientes',
      report.metrics.processedVolume,
      null,
      'Ventas de organizadores; no es ingreso propio',
    ],
    ['K8:M11', 'Organizaciones activas', report.platform.activeOrganizations, null, 'Cuentas con actividad'],
  ];
  metricCards.forEach(([range, label, value, currency, source]) => {
    const [start, end] = range.split(':');
    const startCell = summary.getCell(start);
    summary.mergeCells(range);
    startCell.value = {
      richText: [
        { text: `${label}\n`, font: { size: 11, color: { argb: XLSX_COLORS.muted }, bold: true } },
        {
          text: platformMetricDisplay(value, currency),
          font: { size: 21, bold: true, color: { argb: XLSX_COLORS.primary } },
        },
        {
          text: `\n${source}${value?.mixedCurrencies ? ' · importes separados por moneda' : ''}`,
          font: { size: 9, color: { argb: XLSX_COLORS.muted } },
        },
      ],
    };
    styleCell(startCell, { fill: XLSX_COLORS.surface, alignment: { wrapText: true, indent: 1 } });
    const [, startRow] = start.match(/([A-Z]+)(\d+)/);
    const [, endRow] = end.match(/([A-Z]+)(\d+)/);
    for (let row = Number(startRow); row <= Number(endRow); row += 1) summary.getRow(row).height = 22;
  });
};
module.exports = { renderPlatformMetricCards };
