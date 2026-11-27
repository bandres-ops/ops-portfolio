import { formatMonthLabel } from '../../../utils/financialReportFormatting.js';
export function buildCurrencyTimelineSeries({ sourceItems, chartCurrency, isDaily, period }) {
  let running = 0;
  const currencyData = sourceItems.map((item) => {
    const bucket = (item.totalsByCurrency || []).find((value) => value.currency === chartCurrency);
    if (bucket && item === sourceItems[0]) running = Number(bucket.openingBalance || 0);
    running += Number(bucket?.netMovement ?? bucket?.income ?? 0);
    const dateValue = isDaily ? item.day : item.month;
    return {
      label: item.label || formatMonthLabel(dateValue),
      balance: running,
      movement: Number(bucket?.netMovement ?? bucket?.income ?? 0),
      refunds: Number(bucket?.refundedAmount || 0),
    };
  });
  const visible = period === 'all' ? currencyData : currencyData.slice(-Number(period) * (isDaily ? 31 : 1));
  return { visible };
}
