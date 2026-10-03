const localeFor = (currency) => ({ USD: 'en-US', EUR: 'es-ES', ARS: 'es-AR', MXN: 'es-MX', COP: 'es-CO', CLP: 'es-CL' }[currency] || 'es-AR');

export const formatFinanceAmount = (amount, currency) => {
  if (!currency || String(currency).toUpperCase() === 'UNKNOWN') {
    return `${amount ?? '—'} · Moneda no registrada`;
  }
  return new Intl.NumberFormat(localeFor(currency), {
    style: 'currency', currency: String(currency).toUpperCase(), maximumFractionDigits: 2,
  }).format(Number(amount || 0));
};

export const formatFinanceBuckets = (buckets, amountKey = 'amount') => (buckets || []).map((bucket) => ({
  currency: bucket.currency || 'UNKNOWN',
  amount: bucket[amountKey],
  label: formatFinanceAmount(bucket[amountKey], bucket.currency),
}));
