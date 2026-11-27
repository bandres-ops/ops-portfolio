const { formatMixedPlatformMetric } = require('./platformWorkbookFormatting');
const availabilityLabel = (metric) => {
  if (metric?.activeSubscriptions === 0) return metric.expiredSubscriptions > 0 ? 'Sin suscripciones vigentes' : 'Sin suscripciones de pago';
  if (metric?.verifiedSubscriptions === 0 && metric?.unverifiedSubscriptions > 0) return 'Sin cobros verificables';
  return null;
};
const platformMetricDisplay = (metric, fallbackCurrency) => {
  const unavailable = availabilityLabel(metric);
  if (unavailable) return unavailable;
  if (metric?.mixedCurrencies) return formatMixedPlatformMetric({ metric });
  const isMetric = metric !== null && typeof metric === 'object';
  if (isMetric && metric.current == null) return 'A consultar';
  const value = isMetric ? metric.current : metric;
  const currency = isMetric ? metric.currency : fallbackCurrency;
  return currency && currency !== 'UNKNOWN' ? new Intl.NumberFormat('es-AR', {
    style: 'currency', currency, maximumFractionDigits: metric?.activeSubscriptions !== undefined ? 2 : 0,
  }).format(value || 0) : String(value || 0);
};
module.exports = { platformMetricDisplay };
