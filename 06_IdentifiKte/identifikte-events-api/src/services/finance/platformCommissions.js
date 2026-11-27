const { buildRecordedFees } = require('./recordedFees');

const commissionMetric = (rows, previousRows, field, source) => {
  const buckets = (items) => buildRecordedFees(items).totalsByCurrency.map((bucket) => ({
    currency: bucket.currency,
    amount: field === 'receivable' ? (bucket.amount == null || bucket.collected == null ? null : Math.max(0, bucket.amount - bucket.collected))
      : field === 'collected' ? bucket.collected : bucket.amount,
    estimatedCount: bucket.estimatedCount, unknownCount: field === 'collected' ? 0 : bucket.unknownCount,
  }));
  const currentByCurrency = buckets(rows);
  const previousByCurrency = buckets(previousRows);
  const currency = currentByCurrency.length === 1 ? currentByCurrency[0].currency
    : currentByCurrency.length === 0 && previousByCurrency.length === 1 ? previousByCurrency[0].currency : null;
  return {
    current: currentByCurrency.length > 1 ? null : currentByCurrency[0]?.amount ?? (rows.length ? null : 0),
    previous: currency ? previousByCurrency.find((bucket) => bucket.currency === currency)?.amount ?? (previousRows.length ? null : 0) : null,
    currency,
    mixedCurrencies: currentByCurrency.length > 1, currentByCurrency, previousByCurrency, source,
    estimatedCount: rows.reduce((sum, row) => sum + Number(row.estimated_count || 0), 0),
    currencyUnavailable: currentByCurrency.some((bucket) => bucket.currency === 'UNKNOWN'),
  };
};

const buildPlatformCommissions = (rows, periodStart) => {
  const isCurrent = (row) => new Date(row.month).getTime() >= new Date(periodStart).getTime();
  const current = rows.filter(isCurrent);
  const previous = rows.filter((row) => !isCurrent(row));
  const earned = commissionMetric(current, previous, 'amount', 'Comisiones de ventas pagadas por todos los medios; incluye estimaciones históricas identificadas.');
  const collected = commissionMetric(current, previous, 'collected', 'Comisiones cuyo cobro por IdentifiKte tiene confirmación; pagar una entrada al organizador no confirma el pago de su comisión.');
  const receivable = commissionMetric(current, previous, 'receivable', 'Comisión de ventas pagadas menos cobros de comisión confirmados. Las estimaciones históricas requieren revisión.');
  const byMonth = new Map();
  const byOrganization = new Map();
  for (const row of current) {
    const month = new Date(row.month).toISOString();
    byMonth.set(month, [...(byMonth.get(month) || []), row]);
    byOrganization.set(row.organization_id, [...(byOrganization.get(row.organization_id) || []), row]);
  }
  return {
    earned, collected, receivable,
    monthly: [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).flatMap(([month, items]) =>
      commissionMetric(items, [], 'amount', '').currentByCurrency.map((bucket) => ({ month, currency: bucket.currency, commissions: bucket.amount, estimatedCount: bucket.estimatedCount }))),
    organizations: [...byOrganization.entries()].map(([orgId, items]) => ({ orgId, orgName: items[0].organization_name,
      earned: commissionMetric(items, [], 'amount', ''), receivable: commissionMetric(items, [], 'receivable', ''),
      collected: commissionMetric(items, [], 'collected', '') })),
  };
};

module.exports = { buildPlatformCommissions, commissionMetric };
