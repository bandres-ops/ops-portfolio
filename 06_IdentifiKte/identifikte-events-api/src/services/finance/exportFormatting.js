const MAX_EXPORT_ROWS = 100;
const DEFAULT_EXPORT_ROWS = 50;
const monthLabelFormatter = new Intl.DateTimeFormat('es-AR', {
  month: 'short',
  year: 'numeric',
});
const toNumber = (value) => Number.parseFloat(value || 0);
const REPORT_COLORS = {
  navy: '071D2A',
  navySoft: '0C2D3E',
  teal: '10D7B2',
  cyan: '3DE9E1',
  text: 'F5FBFF',
  muted: 'A8BBC8',
  border: '214555',
  surface: 'EAF3F6',
  surfaceAlt: 'F6FAFB',
  success: '0B7D61',
  warning: '9A6500',
};
const moneyFormat = (currency = 'ARS') => `"${currency}" #,##0`;
const formatCurrencyForLabel = (value, currency = 'ARS') =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(toNumber(value));
const formatCurrencyBuckets = (value, currency, buckets, field) => {
  if (Array.isArray(buckets) && buckets.length > 1)
    return buckets
      .map((bucket) => `${formatCurrencyForLabel(bucket[field], bucket.currency)} ${bucket.currency}`)
      .join(' · ');
  return value == null ? '—' : formatCurrencyForLabel(value, currency || buckets?.[0]?.currency || 'ARS');
};
const addBorder = (cell) => {
  cell.border = {
    top: { style: 'thin', color: { argb: REPORT_COLORS.border } },
    left: { style: 'thin', color: { argb: REPORT_COLORS.border } },
    bottom: { style: 'thin', color: { argb: REPORT_COLORS.border } },
    right: { style: 'thin', color: { argb: REPORT_COLORS.border } },
  };
};
const normalizeMonthLabel = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || '');
  return monthLabelFormatter.format(date).replace('.', '');
};
const sanitizeFilenamePart = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'report';
const safeSpreadsheetText = (value) => {
  if (value === null || value === undefined) return value;
  const text = String(value);
  return /^[=+\-@]/.test(text) ? `'${text}` : text;
};
module.exports = {
  MAX_EXPORT_ROWS,
  DEFAULT_EXPORT_ROWS,
  toNumber,
  REPORT_COLORS,
  moneyFormat,
  formatCurrencyForLabel,
  formatCurrencyBuckets,
  addBorder,
  normalizeMonthLabel,
  sanitizeFilenamePart,
  safeSpreadsheetText,
};
