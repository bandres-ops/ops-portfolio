const { toNumber } = require('./financePrimitives');
const buildFinanceSummary = ({
  summary,
  totalProjectedRevenue,
  projectedTotalsByCurrency,
  summaryCurrencyCount,
}) => {
  return {
    totalIncome: summary.total_income == null ? null : toNumber(summary.total_income),
    pendingCollection: summary.pending_collection == null ? null : toNumber(summary.pending_collection),
    currency: summary.currency,
    mixedCurrencies: summary.mixedCurrencies,
    totalsByCurrency: summary.totalsByCurrency.map((bucket) => ({
      currency: bucket.currency,
      totalIncome: bucket.total_income,
      pendingCollection: bucket.pending_collection,
      averagePerRegistration: bucket.average_per_registration,
    })),
    ticketsSold: Number.parseInt(summary.tickets_sold, 10) || 0,
    ticketsPaid: Number.parseInt(summary.tickets_paid, 10) || 0,
    providerTicketsSold: Number.parseInt(summary.provider_tickets_sold, 10) || 0,
    manualTicketsSold: Number.parseInt(summary.manual_tickets_sold, 10) || 0,
    bankTransferTicketsSold: Number.parseInt(summary.bank_transfer_tickets_sold, 10) || 0,
    complimentaryTickets: Number.parseInt(summary.complimentary_tickets, 10) || 0,
    ticketsPending: Number.parseInt(summary.tickets_pending, 10) || 0,
    ticketsRefunded: Number.parseInt(summary.tickets_refunded, 10) || 0,
    checkIns: Number.parseInt(summary.check_ins, 10) || 0,
    averagePerRegistration:
      summary.average_per_registration == null ? null : toNumber(summary.average_per_registration),
    attendanceRate:
      Number.parseInt(summary.tickets_paid, 10) > 0
        ? (Number.parseInt(summary.check_ins, 10) || 0) / Number.parseInt(summary.tickets_paid, 10)
        : null,
    projectedRevenue: totalProjectedRevenue,
    projectedMixedCurrencies: projectedTotalsByCurrency.length > 1,
    projectedTotalsByCurrency,
    averagePerRegistrationMixedCurrencies: summaryCurrencyCount > 1,
  };
};
module.exports = { buildFinanceSummary };
