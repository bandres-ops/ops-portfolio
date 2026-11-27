const buildRecordedFees = (rows) => {
  const currencies = new Map();
  const rates = new Set();
  let unknownRate = false;
  for (const row of rows) {
    const bucket = currencies.get(row.currency) || { currency: row.currency, minor: 0n, collected: 0n, unknownCount: 0, estimatedCount: 0 };
    bucket.minor += BigInt(row.amount_minor);
    bucket.unknownCount += Number(row.unknown_count);
    bucket.collected += BigInt(row.collected_minor || 0);
    bucket.estimatedCount += Number(row.estimated_count || 0);
    currencies.set(row.currency, bucket);
    const rate = row.fee_percent == null ? null : Number(row.fee_percent);
    if (rate == null || !Number.isFinite(rate) || rate < 0 || rate > 100) unknownRate = true;
    else rates.add(rate);
  }
  const totalsByCurrency = [...currencies.values()].map((bucket) => ({
    currency: bucket.currency,
    amount: bucket.unknownCount || bucket.minor > BigInt(Number.MAX_SAFE_INTEGER) ? null : Number(bucket.minor) / 100,
    unknownCount: bucket.unknownCount,
    estimatedCount: bucket.estimatedCount,
    collected: bucket.collected > BigInt(Number.MAX_SAFE_INTEGER) ? null : Number(bucket.collected) / 100,
  }));
  return {
    source: 'registration_snapshot',
    rates: [...rates].sort((a, b) => a - b),
    unknownRate,
    complete: totalsByCurrency.every((bucket) => bucket.amount != null),
    estimatedCount: totalsByCurrency.reduce((sum, bucket) => sum + bucket.estimatedCount, 0),
    amount: totalsByCurrency.length > 1 ? null : totalsByCurrency[0]?.amount ?? (rows.length ? null : 0),
    totalsByCurrency,
  };
};

module.exports = { buildRecordedFees };
