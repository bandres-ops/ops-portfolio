const buildRecordedFees = (rows) => {
  const currencies = new Map();
  const rates = new Set();
  let unknownRate = false;
  for (const row of rows) {
    const bucket = currencies.get(row.currency) || { currency: row.currency, minor: 0n, unknownCount: 0 };
    bucket.minor += BigInt(row.amount_minor);
    bucket.unknownCount += Number(row.unknown_count);
    currencies.set(row.currency, bucket);
    const rate = row.fee_percent == null ? null : Number(row.fee_percent);
    if (rate == null || !Number.isFinite(rate) || rate < 0 || rate > 100) unknownRate = true;
    else rates.add(rate);
  }
  const totalsByCurrency = [...currencies.values()].map((bucket) => ({
    currency: bucket.currency,
    amount: bucket.unknownCount || bucket.minor > BigInt(Number.MAX_SAFE_INTEGER) ? null : Number(bucket.minor) / 100,
    unknownCount: bucket.unknownCount,
  }));
  return {
    source: 'registration_snapshot',
    rates: [...rates].sort((a, b) => a - b),
    unknownRate,
    complete: totalsByCurrency.every((bucket) => bucket.amount != null),
    amount: totalsByCurrency.length > 1 ? null : totalsByCurrency[0]?.amount ?? (rows.length ? null : 0),
    totalsByCurrency,
  };
};

module.exports = { buildRecordedFees };
