const summarizeRevenueProjection = ({
  projectedByCurrency,
  addonsIncomeByCurrency,
  addonsProjectedByCurrency,
  summary,
}) => {
  const projectedTotalsByCurrency = [...projectedByCurrency]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amount]) => ({ currency, amount }));
  const addonIncomeTotalsByCurrency = [...addonsIncomeByCurrency]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amount]) => ({ currency, amount }));
  const addonProjectedTotalsByCurrency = [...addonsProjectedByCurrency]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amount]) => ({ currency, amount }));
  const incomeCurrencies = new Set(addonIncomeTotalsByCurrency.map((row) => row.currency));
  const projectedAddonCurrencies = new Set(addonProjectedTotalsByCurrency.map((row) => row.currency));
  const summaryCurrencyCount = new Set(summary.totalsByCurrency.map((row) => row.currency)).size;
  const totalProjectedRevenue =
    projectedTotalsByCurrency.length > 1 ? null : projectedTotalsByCurrency[0]?.amount || 0;
  const addonsIncome = incomeCurrencies.size > 1 ? null : addonIncomeTotalsByCurrency[0]?.amount || 0;
  const addonsProjected =
    projectedAddonCurrencies.size > 1 ? null : addonProjectedTotalsByCurrency[0]?.amount || 0;
  return {
    projectedTotalsByCurrency,
    addonIncomeTotalsByCurrency,
    addonProjectedTotalsByCurrency,
    summaryCurrencyCount,
    totalProjectedRevenue,
    addonsIncome,
    addonsProjected,
    incomeCurrencies,
    projectedAddonCurrencies,
  };
};
module.exports = { summarizeRevenueProjection };
