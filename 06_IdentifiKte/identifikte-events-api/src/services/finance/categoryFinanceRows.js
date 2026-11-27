const { groupRows } = require('./financePrimitives');
const { collapseCurrencyRows } = require('./financePrimitives');
const { toNumber } = require('./financePrimitives');
const buildCategoryFinanceRows = ({ categoriesResultRows }) => {
  const ticketCategories = [...groupRows(categoriesResultRows, 'ticket_category').values()]
    .map((rows) => ({
      ...rows[0],
      ...collapseCurrencyRows(
        rows,
        ['income', 'average_price'],
        [
          'tickets_sold',
          'tickets_paid',
          'provider_tickets_sold',
          'manual_tickets_sold',
          'complimentary_tickets',
          'tickets_pending',
        ]
      ),
    }))
    .map((row) => ({
      ticketCategory: row.ticket_category,
      currency: row.currency,
      mixedCurrencies: row.mixedCurrencies,
      totalsByCurrency: row.totalsByCurrency.map((bucket) => ({
        currency: bucket.currency,
        income: bucket.income,
        averagePrice: bucket.average_price,
      })),
      income: row.income == null ? null : toNumber(row.income),
      ticketsSold: Number.parseInt(row.tickets_sold, 10) || 0,
      providerTicketsSold: Number.parseInt(row.provider_tickets_sold, 10) || 0,
      manualTicketsSold: Number.parseInt(row.manual_tickets_sold, 10) || 0,
      complimentaryTickets: Number.parseInt(row.complimentary_tickets, 10) || 0,
      ticketsPending: Number.parseInt(row.tickets_pending, 10) || 0,
      averagePrice: row.average_price == null ? null : toNumber(row.average_price),
    }));
  return { ticketCategories };
};
module.exports = { buildCategoryFinanceRows };
