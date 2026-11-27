const { styleCell } = require('./platformWorkbookFormatting');
const { XLSX_COLORS } = require('./platformWorkbookFormatting');
const renderPlatformSummaryNotes = ({ summary }) => {
  summary.mergeCells('B13:M13');
  summary.getCell('B13').value = 'Recurrencia, comisiones y actividad de clientes';
  styleCell(summary.getCell('B13'), { fill: XLSX_COLORS.surface, font: { size: 16, bold: true } });
  summary.mergeCells('B14:M14');
  summary.getCell('B14').value =
    'El volumen de entradas es de los organizadores. Los importes no se convierten ni se suman entre monedas.';
  styleCell(summary.getCell('B14'), {
    fill: XLSX_COLORS.surface,
    font: { size: 10, color: { argb: XLSX_COLORS.muted } },
  });
  summary.mergeCells('B29:M29');
  summary.getCell('B29').value =
    'El detalle se incluye en Organizaciones, Mensual, Atención y Comisiones todos los medios (si está disponible).';
  styleCell(summary.getCell('B29'), {
    fill: XLSX_COLORS.background,
    font: { italic: true, color: { argb: XLSX_COLORS.muted } },
  });
  summary.mergeCells('B32:M32');
  summary.getCell('B32').value = 'IdentifiKte · Datos que conectan oportunidades';
  styleCell(summary.getCell('B32'), {
    fill: XLSX_COLORS.background,
    font: { size: 10, bold: true, color: { argb: XLSX_COLORS.primary } },
    alignment: { horizontal: 'right' },
  });
};
module.exports = { renderPlatformSummaryNotes };
