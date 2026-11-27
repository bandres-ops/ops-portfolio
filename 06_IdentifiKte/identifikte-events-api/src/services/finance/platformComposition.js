const { buildPlatformMetrics } = require('./platformMetricCalculations');
const { preparePlatformMetrics } = require('./platformMetricCalculations');
const { groupPlatformOrganizations } = require('./platformOrganizations');
const { toNumber } = require('./financePrimitives');
const { normalizeMonthLabel } = require('./financePrimitives');
const buildPlatformFinanceReport = ({
  financeResult,
  countsResult,
  monthlyResult,
  planResult,
  alertsResult,
  organizationsResult,
  alertDetailsResult,
  saasMrr,
  periodMonths,
  periodStart,
  periodEnd,
  previousStart,
}) => {
  const financeRows = financeResult.rows || [];
  const counts = countsResult.rows[0] || {};
  const alerts = alertsResult.rows[0] || {};
  const { ticketsSold, ticketsPending, previousTicketsSold, previousTicketsPending, platformMoneyMetric } =
    preparePlatformMetrics({ financeRows });
  const { organizationRows } = groupPlatformOrganizations({ organizationsResult });

  return {
    period: { months: periodMonths, start: periodStart, end: periodEnd, comparisonStart: previousStart },
    metrics: buildPlatformMetrics({ saasMrr, platformMoneyMetric, financeRows }),
    platform: {
      activeOrganizations: parseInt(counts.active_organizations, 10) || 0,
      previousActiveOrganizations: parseInt(counts.previous_active_organizations, 10) || 0,
      activeEvents: parseInt(counts.active_events, 10) || 0,
      previousActiveEvents: parseInt(counts.previous_active_events, 10) || 0,
      totalEvents: parseInt(counts.total_events, 10) || 0,
      ticketsSold,
      previousTicketsSold,
      ticketsPending,
      paymentRate:
        ticketsSold + ticketsPending > 0 ? (ticketsSold / (ticketsSold + ticketsPending)) * 100 : 0,
      previousPaymentRate:
        previousTicketsSold + previousTicketsPending > 0
          ? (previousTicketsSold / (previousTicketsSold + previousTicketsPending)) * 100
          : null,
    },
    alerts: {
      overdueInvoices: parseInt(alerts.overdue_invoices, 10) || 0,
      upcomingRenewals: parseInt(alerts.upcoming_renewals, 10) || 0,
      pendingReconciliations: parseInt(alerts.pending_reconciliations, 10) || 0,
      failedPayments: parseInt(alerts.failed_payments, 10) || 0,
    },
    alertDetails: alertDetailsResult.rows.map((row) => ({
      type: row.type,
      id: row.id,
      orgId: row.org_id,
      orgName: row.org_name,
      planName: row.plan_name,
      amount: toNumber(row.amount),
      currency: row.currency || 'UNKNOWN',
      currencyUnavailable: Boolean(row.currency_unavailable),
      effectiveAt: row.effective_at,
      status: row.status,
    })),
    monthly: monthlyResult.rows
      .filter((row) => row.currency)
      .map((row) => ({
        month: row.month_start,
        currency: String(row.currency).toUpperCase(),
        label: normalizeMonthLabel(row.month_start),
        commissions: toNumber(row.commissions),
        volume: toNumber(row.volume),
      })),
    planDistribution: planResult.rows.map((row) => {
      const recurring = saasMrr.byPlan.find((plan) => plan.planId === row.plan_id);
      return {
        planName: row.plan_name,
        billingMode: row.billing_mode,
        organizations: parseInt(row.organizations, 10) || 0,
        activeSubscriptions: recurring?.activeSubscriptions || 0,
        expiredSubscriptions: recurring?.expiredSubscriptions || 0,
        verifiedSubscriptions: recurring?.verifiedSubscriptions || 0,
        unverifiedSubscriptions: recurring?.unverifiedSubscriptions || 0,
        currentByCurrency: recurring?.currentByCurrency || [],
      };
    }),
    organizations: organizationRows.map((row) => ({
      orgId: row.org_id,
      orgName: row.org_name,
      planName: row.plan_name,
      feePercent: toNumber(row.fee_percent),
      eventCount: parseInt(row.event_count, 10) || 0,
      currency: row.currency,
      mixedCurrencies: row.mixedCurrencies,
      totalVolume: row.totalVolume,
      totalVolumeByCurrency: row.totalVolumeByCurrency,
      platformRevenue: row.platformRevenue,
      platformRevenueByCurrency: row.platformRevenueByCurrency,
      billingStatus: row.billing_status,
      organizationStatus: row.org_status,
      lastActivity: row.last_activity,
    })),
  };
};
module.exports = { buildPlatformFinanceReport };
