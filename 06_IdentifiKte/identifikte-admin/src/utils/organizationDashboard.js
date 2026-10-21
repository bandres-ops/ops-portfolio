import { formatFinanceAmount } from './financeMoney';

export function getOrganizationDashboardMetrics(metrics = {}) {
  return {
    activeEvents: Number(metrics.activeEvents || 0),
    upcoming30Days: Number(metrics.upcoming30Days || 0),
    totalRegistrations: Number(metrics.totalRegistrations || 0),
    revenueByCurrency: Array.isArray(metrics.confirmedRevenueByCurrency)
      ? metrics.confirmedRevenueByCurrency
      : [],
  };
}

export function formatDashboardRevenue(metrics) {
  const buckets = metrics?.revenueByCurrency || [];
  if (!buckets.length) return 'Sin cobros registrados';

  return buckets.map(({ currency, amount }) => (
    currency
      ? `${formatFinanceAmount(amount, currency)} ${String(currency).toUpperCase()}`
      : `${amount == null ? '—' : Number(amount).toLocaleString('es-AR')} · Moneda no informada`
  )).join(' / ');
}
