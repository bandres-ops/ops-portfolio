const numberFormatter = new Intl.NumberFormat('es-AR');
const formatMoney = (value, currency, fractionDigits = 0) => {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  const code = String(currency || '').toUpperCase();
  if (!code || code === 'UNKNOWN')
    return `${Number(value).toLocaleString('es-AR', {
      maximumFractionDigits: fractionDigits,
      minimumFractionDigits: fractionDigits,
    })} · Moneda no registrada`;
  const locales = {
    ARS: 'es-AR',
    MXN: 'es-MX',
    COP: 'es-CO',
    CLP: 'es-CL',
    USD: 'en-US',
    EUR: 'es-ES',
  };
  return (
    new Intl.NumberFormat(locales[currency] || 'es-AR', {
      style: 'currency',
      currency: code || 'ARS',
      maximumFractionDigits: fractionDigits,
      minimumFractionDigits: fractionDigits,
    }).format(Number(value || 0)) + ` ${code || 'Moneda no registrada'}`
  );
};
const formatCurrencyBreakdown = (value, currency, buckets = [], field) => {
  const list = Array.isArray(buckets) ? buckets : [];
  if (list.length > 1) return list.map((bucket) => formatMoney(bucket[field], bucket.currency)).join('\n');
  return formatMoney(value, currency || list[0]?.currency);
};
const formatCount = (value) => numberFormatter.format(Number(value || 0));
const formatMonthLabel = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || '');
  return new Intl.DateTimeFormat('es-AR', { month: 'short', year: 'numeric' }).format(date).replace('.', '');
};
export { formatMoney, formatCurrencyBreakdown, formatCount, formatMonthLabel };
