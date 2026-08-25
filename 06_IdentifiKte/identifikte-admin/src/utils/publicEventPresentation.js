const locales = { ARS: 'es-AR', MXN: 'es-MX', COP: 'es-CO', CLP: 'es-CL', USD: 'en-US', EUR: 'es-ES' };

export const formatMoney = (value, currency = 'ARS') => new Intl.NumberFormat(
  locales[currency] || 'es-AR',
  { style: 'currency', currency, maximumFractionDigits: 0 }
).format(Number(value || 0));
