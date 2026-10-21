const localeFor = (currency) => ({ USD: 'en-US', EUR: 'es-ES', ARS: 'es-AR', MXN: 'es-MX', COP: 'es-CO', CLP: 'es-CL' }[currency] || 'es-AR');

export const formatFinanceAmount = (amount, currency, fractionDigits = 2) => {
  const code = String(currency || '').toUpperCase();
  if (!code || code === 'UNKNOWN') {
    return `${amount ?? '—'} · Moneda no registrada`;
  }
  if (amount == null || !Number.isFinite(Number(amount))) return `— · ${code}`;
  const formatted = new Intl.NumberFormat(localeFor(code), {
    style: 'currency', currency: code, maximumFractionDigits: fractionDigits, minimumFractionDigits: fractionDigits,
  }).format(Number(amount));
  return `${formatted} ${code}`;
};

export const formatFinanceBuckets = (buckets, amountKey = 'amount') => (buckets || []).map((bucket) => ({
  currency: bucket.currency || 'UNKNOWN',
  amount: bucket[amountKey],
  label: formatFinanceAmount(bucket[amountKey], bucket.currency),
}));
