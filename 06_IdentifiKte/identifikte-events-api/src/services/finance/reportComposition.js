const { buildFinanceSummary } = require('./financeSummary');
const { buildRevenueProjection } = require('./revenueProjection');
const { buildCategoryFinanceRows } = require('./categoryFinanceRows');
const { buildDailyFinanceRows } = require('./dailyFinanceRows');
const { buildMonthlyFinanceRows } = require('./monthlyFinanceRows');
const { buildEventFinanceRows } = require('./eventFinanceRows');
const { buildAddonTimeline } = require('./addonTimeline');
const { collapseCurrencyRows } = require('./financePrimitives');

const { toNumber } = require('./financePrimitives');

const buildFinanceReport = ({
  eventId = null,
  organizationId = null,
  summaryResultRows,
  monthlyResultRows,
  dailyResultRows,
  addonTimelineRows,
  recentMovementRows,
  eventsResultRows,
  categoriesResultRows,
  projectedResultRows,
  consumedByRow = new Map(),
}) => {
  const summary = collapseCurrencyRows(
    summaryResultRows || [],
    ['total_income', 'pending_collection', 'average_per_registration'],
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
  );
  const { addonsByMonth, addonsByDay } = buildAddonTimeline({ addonTimelineRows });
  const { events } = buildEventFinanceRows({ eventsResultRows });

  const { monthly } = buildMonthlyFinanceRows({ monthlyResultRows, addonsByMonth });

  const { daily } = buildDailyFinanceRows({ dailyResultRows, addonsByDay });

  const { ticketCategories } = buildCategoryFinanceRows({ categoriesResultRows });

  const topEvent = events[0] || null;

  // Calculate projected revenue and add-ons metrics

  const {
    projectedTotalsByCurrency,
    addonIncomeTotalsByCurrency,
    addonProjectedTotalsByCurrency,
    summaryCurrencyCount,
    totalProjectedRevenue,
    addonsIncome,
    addonsProjected,
    incomeCurrencies,
    projectedAddonCurrencies,
    addonDetails,
  } = buildRevenueProjection({ projectedResultRows, consumedByRow, events, summary });

  return {
    scope: eventId ? 'event' : organizationId ? 'organization' : 'superadmin',
    eventId,
    summary: buildFinanceSummary({
      summary,
      totalProjectedRevenue,
      projectedTotalsByCurrency,
      summaryCurrencyCount,
    }),
    addons: {
      income: addonsIncome,
      projected: addonsProjected,
      mixedCurrencies: incomeCurrencies.size > 1 || projectedAddonCurrencies.size > 1,
      incomeTotalsByCurrency: addonIncomeTotalsByCurrency,
      projectedTotalsByCurrency: addonProjectedTotalsByCurrency,
      details: addonDetails,
    },
    topEvent,
    monthly,
    daily,
    events,
    ticketCategories,
    recentMovements: recentMovementRows.map((row) => ({
      occurredAt: row.occurred_at,
      type: row.entry_type,
      provider: row.provider,
      source: row.source,
      amount: toNumber(row.amount),
      currency: row.currency || 'ARS',
    })),
  };
};
module.exports = { buildFinanceReport };
