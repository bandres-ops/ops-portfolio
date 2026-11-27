const XLSX_COLORS = {
  background: 'FF07131A',
  surface: 'FF10232F',
  border: 'FF29404C',
  primary: 'FF29E0B4',
  secondary: 'FF8B6DFF',
  text: 'FFF4F8FA',
  muted: 'FF9CB0BA',
  warning: 'FFE8B74A',
  danger: 'FFFF7070',
};
const xlsxCurrency = (currency = 'ARS') => `"${String(currency).toUpperCase()}" #,##0`;
const xlsxDate = (value) =>
  value
    ? new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: 'short', year: 'numeric' }).format(
        new Date(value)
      )
    : 'Sin actividad';
const xlsxMonth = (value) =>
  new Intl.DateTimeFormat('es-AR', { month: 'short', year: 'numeric' })
    .format(new Date(value))
    .replace('.', '');
const styleWorkbookSheet = (sheet) => {
  sheet.views = [{ showGridLines: false, state: 'frozen', ySplit: 1 }];
  sheet.pageSetup = {
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.25, right: 0.25, top: 0.35, bottom: 0.35, header: 0.15, footer: 0.15 },
  };
  sheet.properties.defaultRowHeight = 20;
};
const fillRange = (sheet, range, color) =>
  (sheet.getCell(range).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } });
const styleCell = (cell, options = {}) => {
  cell.font = { name: 'Aptos', size: 10, color: { argb: XLSX_COLORS.text }, ...(options.font || {}) };
  cell.alignment = { vertical: 'middle', ...(options.alignment || {}) };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: options.fill || XLSX_COLORS.surface } };
  cell.border = options.border || {
    top: { style: 'thin', color: { argb: XLSX_COLORS.border } },
    left: { style: 'thin', color: { argb: XLSX_COLORS.border } },
    bottom: { style: 'thin', color: { argb: XLSX_COLORS.border } },
    right: { style: 'thin', color: { argb: XLSX_COLORS.border } },
  };
};
const billingLabel = (status) =>
  ({ current: 'Al día', pending: 'Pendiente', overdue: 'Vencido', failed: 'Con fallos' }[status] ||
  status ||
  '-');
const formatMixedPlatformMetric = ({ metric }) =>
  (metric.currentByCurrency || [])
    .map(
      (row) =>
        row.amount == null ? `A consultar ${row.currency}` : row.currency === 'UNKNOWN' ? `${row.amount} · moneda sin registrar` : `${new Intl.NumberFormat('es-AR', {
          style: 'currency',
          currency: row.currency,
          maximumFractionDigits: metric.activeSubscriptions !== undefined ? 2 : 0,
        }).format(row.amount)} ${row.currency}`
    )
    .join(' · ') || '—';
module.exports = {
  XLSX_COLORS,
  xlsxCurrency,
  xlsxDate,
  xlsxMonth,
  styleWorkbookSheet,
  fillRange,
  styleCell,
  billingLabel,
  formatMixedPlatformMetric,
};
