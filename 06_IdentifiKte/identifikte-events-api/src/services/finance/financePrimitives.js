const toNumber = (value) => Number.parseFloat(value || 0);
const collapseCurrencyRows = (rows, moneyFields, countFields = []) => {
  const byCurrency = new Map();
  for (const row of rows) {
    const currency = String(row.currency || 'ARS').toUpperCase();
    const bucket = byCurrency.get(currency) || { currency };
    for (const field of moneyFields) bucket[field] = toNumber(bucket[field]) + toNumber(row[field]);
    for (const field of countFields)
      bucket[field] = Number(bucket[field] || 0) + Number.parseInt(row[field], 10) || 0;
    byCurrency.set(currency, bucket);
  }
  const totalsByCurrency = [...byCurrency.values()].sort((a, b) => a.currency.localeCompare(b.currency));
  const mixedCurrencies = totalsByCurrency.length > 1;
  const output = {
    currency: totalsByCurrency.length === 1 ? totalsByCurrency[0].currency : null,
    mixedCurrencies,
    totalsByCurrency,
  };
  for (const field of moneyFields) output[field] = mixedCurrencies ? null : totalsByCurrency[0]?.[field] ?? 0;
  for (const field of countFields)
    output[field] = rows.reduce((sum, row) => sum + (Number.parseInt(row[field], 10) || 0), 0);
  return output;
};
const groupRows = (rows, keyField) => {
  const groups = new Map();
  for (const row of rows) {
    const key = row[keyField] instanceof Date ? row[keyField].toISOString() : String(row[keyField]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return groups;
};
const periodKey = (value, unit) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return unit === 'month' ? `${year}-${month}-01` : `${year}-${month}-${day}`;
};
const monthLabelFormatter = new Intl.DateTimeFormat('es-AR', {
  month: 'short',
  year: 'numeric',
});
const normalizeMonthLabel = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || '');
  return monthLabelFormatter.format(date).replace('.', '');
};
const getOrganizationFeeBreakdown = (summary = {}, feePercent = 0) => {
  if (summary.platformFees) return require('./recordedFeeBreakdown').recordedFeeBreakdown(summary, feePercent);
  const effectiveFeePercent = Math.max(0, toNumber(feePercent));
  const grossIncome = summary.totalIncome == null ? null : toNumber(summary.totalIncome);
  const currencyBuckets = summary.totalsByCurrency || [];
  const bucketsHaveMixedCurrency = currencyBuckets.length > 1;
  const platformDeduction = grossIncome == null ? null : grossIncome * (effectiveFeePercent / 100);
  const organizerNetIncome = grossIncome == null ? null : grossIncome - platformDeduction;
  const deductionBuckets = currencyBuckets.map((bucket) => ({
    currency: bucket.currency,
    amount: (toNumber(bucket.totalIncome) * effectiveFeePercent) / 100,
  }));
  const netBuckets = currencyBuckets.map((bucket) => ({
    currency: bucket.currency,
    amount: toNumber(bucket.totalIncome) * (1 - effectiveFeePercent / 100),
  }));

  return {
    effectiveFeePercent,
    grossIncome,
    currencyBuckets,
    bucketsHaveMixedCurrency,
    platformDeduction,
    organizerNetIncome,
    deductionBuckets,
    netBuckets,
  };
};
module.exports = {
  toNumber,
  collapseCurrencyRows,
  groupRows,
  periodKey,
  normalizeMonthLabel,
  getOrganizationFeeBreakdown,
};
