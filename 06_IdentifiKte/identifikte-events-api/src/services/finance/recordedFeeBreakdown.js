const recordedFeeBreakdown = (summary, feePercent) => {
  const fees = summary.platformFees;
  const currencyBuckets = summary.totalsByCurrency || [];
  const deductionBuckets = currencyBuckets.map((bucket) => ({
    currency: bucket.currency,
    amount: fees.totalsByCurrency.find((fee) => fee.currency === bucket.currency)?.amount
      ?? (fees.totalsByCurrency.length ? null : 0),
  }));
  const netBuckets = currencyBuckets.map((bucket, index) => ({
    currency: bucket.currency,
    amount: deductionBuckets[index].amount == null ? null : Number(bucket.totalIncome) - deductionBuckets[index].amount,
  }));
  const grossIncome = summary.totalIncome == null ? null : Number(summary.totalIncome);
  return {
    effectiveFeePercent: fees.rates.length === 1 && !fees.unknownRate ? fees.rates[0] : null,
    currentPlanFeePercent: feePercent,
    grossIncome,
    currencyBuckets,
    bucketsHaveMixedCurrency: currencyBuckets.length > 1,
    platformDeduction: fees.amount,
    organizerNetIncome: grossIncome == null || fees.amount == null ? null : grossIncome - fees.amount,
    deductionBuckets,
    netBuckets,
  };
};

module.exports = { recordedFeeBreakdown };
