const { groupRows } = require('./financePrimitives');
const { collapseCurrencyRows } = require('./financePrimitives');
const { toNumber } = require('./financePrimitives');
const buildEventFinanceRows = ({ eventsResultRows }) => {
  const events = [...groupRows(eventsResultRows, 'event_id').values()]
    .map((rows) => ({
      ...rows[0],
      ...collapseCurrencyRows(
        rows,
        ['income', 'pending_collection', 'average_per_registration'],
        [
          'tickets_sold',
          'tickets_paid',
          'provider_tickets_sold',
          'manual_tickets_sold',
          'bank_transfer_tickets_sold',
          'complimentary_tickets',
          'tickets_pending',
          'tickets_refunded',
          'check_ins',
        ]
      ),
    }))
    .map((row) => ({
      eventId: row.event_id,
      eventName: row.event_name,
      eventSlug: row.event_slug,
      eventStatus: row.event_status,
      eventDate: row.event_date,
      currency: row.currency,
      mixedCurrencies: row.mixedCurrencies,
      totalsByCurrency: row.totalsByCurrency.map((bucket) => ({
        currency: bucket.currency,
        income: bucket.income,
        pendingCollection: bucket.pending_collection,
        averagePerRegistration: bucket.average_per_registration,
      })),
      income: row.income == null ? null : toNumber(row.income),
      pendingCollection: row.pending_collection == null ? null : toNumber(row.pending_collection),
      ticketsSold: Number.parseInt(row.tickets_sold, 10) || 0,
      ticketsPaid: Number.parseInt(row.tickets_paid, 10) || 0,
      providerTicketsSold: Number.parseInt(row.provider_tickets_sold, 10) || 0,
      manualTicketsSold: Number.parseInt(row.manual_tickets_sold, 10) || 0,
      bankTransferTicketsSold: Number.parseInt(row.bank_transfer_tickets_sold, 10) || 0,
      complimentaryTickets: Number.parseInt(row.complimentary_tickets, 10) || 0,
      ticketsPending: Number.parseInt(row.tickets_pending, 10) || 0,
      ticketsRefunded: Number.parseInt(row.tickets_refunded, 10) || 0,
      checkIns: Number.parseInt(row.check_ins, 10) || 0,
      averagePerRegistration:
        row.average_per_registration == null ? null : toNumber(row.average_per_registration),
    }));
  return { events };
};
module.exports = { buildEventFinanceRows };
