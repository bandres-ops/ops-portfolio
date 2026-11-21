const { formatMixedPlatformMetric } = require('./platformWorkbookFormatting');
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
      'Comisiones confirmadas',
      report.metrics.commissionsCollected,
      null,
      'Conciliadas con MP; no implica liquidación',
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
  const metricDisplay = (label, metric, fallbackCurrency) => {
    if (metric?.activeSubscriptions === 0)
      return metric.expiredSubscriptions > 0 ? 'Sin suscripciones vigentes' : 'Sin suscripciones de pago';
    if (metric?.verifiedSubscriptions === 0 && metric?.unverifiedSubscriptions > 0)
      return 'Sin cobros verificables';
    if (metric?.mixedCurrencies) return formatMixedPlatformMetric({ metric });
    const value = typeof metric === 'object' && metric !== null ? metric.current : metric;
    const currency = typeof metric === 'object' && metric !== null ? metric.currency : fallbackCurrency;
    return currency
      ? new Intl.NumberFormat('es-AR', {
          style: 'currency',
          currency,
          maximumFractionDigits: metric?.activeSubscriptions !== undefined ? 2 : 0,
        }).format(value || 0)
      : String(value || 0);
  };
  metricCards.forEach(([range, label, value, currency, source]) => {
    const [start, end] = range.split(':');
    const startCell = summary.getCell(start);
    summary.mergeCells(range);
    startCell.value = {
      richText: [
        { text: `${label}\n`, font: { size: 11, color: { argb: XLSX_COLORS.muted }, bold: true } },
        {
          text: metricDisplay(label, value, currency),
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
