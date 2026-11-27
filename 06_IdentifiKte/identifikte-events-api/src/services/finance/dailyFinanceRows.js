const { groupRows } = require('./financePrimitives');
const { periodKey } = require('./financePrimitives');
const { collapseCurrencyRows } = require('./financePrimitives');
const buildDailyFinanceRows = ({ dailyResultRows, addonsByDay }) => {
  const daily = [...groupRows(dailyResultRows, 'day_start').values()].map((rows) => {
    const row = rows[0];
    const addonBuckets = addonsByDay.get(periodKey(row.day_start, 'day')) || new Map();
    const withAddons = rows.map((item) => ({
      ...item,
      addons_income: addonBuckets.get(String(item.currency || 'ARS').toUpperCase()) || 0,
    }));
    const aggregate = collapseCurrencyRows(
      withAddons,
      ['income', 'net_movement', 'refunded_amount', 'opening_balance', 'addons_income'],
      ['ledger_entry_count']
    );
    return {
      day: row.day_start,
      ...aggregate,
      totalsByCurrency: aggregate.totalsByCurrency.map((bucket) => ({
        currency: bucket.currency,
        income: bucket.income,
        netMovement: bucket.net_movement,
        refundedAmount: bucket.refunded_amount,
        openingBalance: bucket.opening_balance,
        addonsIncome: bucket.addons_income,
      })),
      netMovement: aggregate.net_movement,
      refundedAmount: aggregate.refunded_amount,
      addonsIncome: aggregate.addons_income,
      openingBalance: aggregate.opening_balance,
    };
  });
  return { daily };
};
module.exports = { buildDailyFinanceRows };
