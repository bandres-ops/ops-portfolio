const { groupRows } = require('./financePrimitives');
const { periodKey } = require('./financePrimitives');
const { collapseCurrencyRows } = require('./financePrimitives');
const { normalizeMonthLabel } = require('./financePrimitives');
const { toNumber } = require('./financePrimitives');
const buildMonthlyFinanceRows = ({ monthlyResultRows, addonsByMonth }) => {
  const monthly = [...groupRows(monthlyResultRows, 'month_start').values()].map((rows) => {
    const row = rows[0];
    const addonBuckets = addonsByMonth.get(periodKey(row.month_start, 'month')) || new Map();
    const withAddons = rows.map((item) => ({
      ...item,
      addons_income: addonBuckets.get(String(item.currency || 'ARS').toUpperCase()) || 0,
    }));
    const aggregate = collapseCurrencyRows(
      withAddons,
      ['income', 'pending_collection', 'net_movement', 'refunded_amount', 'opening_balance', 'addons_income'],
      ['ledger_entry_count']
    );
    return {
      month: row.month_start,
      label: normalizeMonthLabel(row.month_start),
      ...aggregate,
      income: aggregate.income,
      pendingCollection: aggregate.pending_collection,
      totalsByCurrency: aggregate.totalsByCurrency.map((bucket) => ({
        currency: bucket.currency,
        income: bucket.income,
        pendingCollection: bucket.pending_collection,
        netMovement: bucket.net_movement,
        refundedAmount: bucket.refunded_amount,
        openingBalance: bucket.opening_balance,
        addonsIncome: bucket.addons_income,
      })),
      netMovement: aggregate.net_movement == null ? null : toNumber(aggregate.net_movement),
      refundedAmount: aggregate.refunded_amount == null ? null : toNumber(aggregate.refunded_amount),
      addonsIncome: aggregate.addons_income == null ? null : toNumber(aggregate.addons_income),
      openingBalance: aggregate.opening_balance == null ? null : toNumber(aggregate.opening_balance),
      ticketsSold: rows.reduce((sum, item) => sum + (Number.parseInt(item.tickets_sold, 10) || 0), 0),
      providerTicketsSold: rows.reduce(
        (sum, item) => sum + (Number.parseInt(item.provider_tickets_sold, 10) || 0),
        0
      ),
      manualTicketsSold: rows.reduce(
        (sum, item) => sum + (Number.parseInt(item.manual_tickets_sold, 10) || 0),
        0
      ),
      complimentaryTickets: rows.reduce(
        (sum, item) => sum + (Number.parseInt(item.complimentary_tickets, 10) || 0),
        0
      ),
      ticketsPending: rows.reduce((sum, item) => sum + (Number.parseInt(item.tickets_pending, 10) || 0), 0),
    };
  });
  return { monthly };
};
module.exports = { buildMonthlyFinanceRows };
