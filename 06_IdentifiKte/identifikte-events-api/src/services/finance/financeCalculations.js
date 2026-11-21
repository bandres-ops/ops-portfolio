const { normalizeRegistrationFormSchema, calculateRegistrationTotal } = require('../registrationFormSchema');

// Pure projections: preserve numeric precision and legacy null/multi-currency semantics.
const toNumber = (value) => Number.parseFloat(value || 0);
const collapseCurrencyRows = (rows, moneyFields, countFields = []) => {
  const byCurrency = new Map();
  for (const row of rows) {
    const currency = String(row.currency || 'ARS').toUpperCase();
    const bucket = byCurrency.get(currency) || { currency };
    for (const field of moneyFields) bucket[field] = toNumber(bucket[field]) + toNumber(row[field]);
    for (const field of countFields)
      bucket[field] = Number(bucket[field] || 0) + Number.parseInt(row[field], 10) || 0;
    byCurrency.set(currency, bucket);
  }
  const totalsByCurrency = [...byCurrency.values()].sort((a, b) => a.currency.localeCompare(b.currency));
  const mixedCurrencies = totalsByCurrency.length > 1;
  const output = {
    currency: totalsByCurrency.length === 1 ? totalsByCurrency[0].currency : null,
    mixedCurrencies,
    totalsByCurrency,
  };
  for (const field of moneyFields) output[field] = mixedCurrencies ? null : totalsByCurrency[0]?.[field] ?? 0;
  for (const field of countFields)
    output[field] = rows.reduce((sum, row) => sum + (Number.parseInt(row[field], 10) || 0), 0);
  return output;
};
const groupRows = (rows, keyField) => {
  const groups = new Map();
  for (const row of rows) {
    const key = row[keyField] instanceof Date ? row[keyField].toISOString() : String(row[keyField]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return groups;
};
const periodKey = (value, unit) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return unit === 'month' ? `${year}-${month}-01` : `${year}-${month}-${day}`;
};
const monthLabelFormatter = new Intl.DateTimeFormat('es-AR', {
  month: 'short',
  year: 'numeric',
});
const normalizeMonthLabel = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || '');
  return monthLabelFormatter.format(date).replace('.', '');
};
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
  const addonsByMonth = new Map();
  const addonsByDay = new Map();
  const schemaByEvent = new Map();

  for (const row of addonTimelineRows) {
    let schema = schemaByEvent.get(row.event_id);
    if (!schema) {
      try {
        schema = normalizeRegistrationFormSchema(row.registration_form_schema);
        schemaByEvent.set(row.event_id, schema);
      } catch {
        continue;
      }
    }
    const amount =
      row.addon_amount == null
        ? toNumber(calculateRegistrationTotal(schema, { additional_data: row.additional_data || {} }))
        : toNumber(row.addon_amount);
    if (amount <= 0) continue;
    const month = periodKey(row.occurred_at, 'month');
    const day = periodKey(row.occurred_at, 'day');
    const currency = String(row.currency || 'ARS').toUpperCase();
    if (month) {
      const bucket = addonsByMonth.get(month) || new Map();
      bucket.set(currency, toNumber(bucket.get(currency)) + amount);
      addonsByMonth.set(month, bucket);
    }
    if (day) {
      const bucket = addonsByDay.get(day) || new Map();
      bucket.set(currency, toNumber(bucket.get(currency)) + amount);
      addonsByDay.set(day, bucket);
    }
  }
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

  const topEvent = events[0] || null;

  // Calculate projected revenue and add-ons metrics

  const projectedMap = {};
  const projectedByCurrency = new Map();

  // Add-ons data
  const addonsIncomeByCurrency = new Map();
  const addonsProjectedByCurrency = new Map();
  let addonDetails = [];

  for (const row of projectedResultRows) {
    const currency = String(row.currency || 'ARS').toUpperCase();
    // 1. Base Projection
    const basePrice = toNumber(row.price);
    const projected = toNumber(row.capacity) * basePrice;
    const eventProjection = projectedMap[row.event_id] || [];
    eventProjection.push({ currency, amount: projected });
    projectedMap[row.event_id] = eventProjection;
    projectedByCurrency.set(currency, toNumber(projectedByCurrency.get(currency)) + projected);

    // 2. Add-ons metrics
    try {
      const schema = normalizeRegistrationFormSchema(row.registration_form_schema);
      const consumed = consumedByRow.get(row);
      if (consumed === undefined) continue;

      for (const field of schema.fields) {
        if (['select', 'radio'].includes(field.type)) {
          for (const option of field.options || []) {
            if (option.price > 0) {
              const count = consumed[field.key]?.[option.value] || 0;
              const income = count * option.price;
              const limitToUse = option.limit != null ? option.limit : count > 0 ? count : 0;
              const projectedAddon = limitToUse * option.price;

              addonsIncomeByCurrency.set(currency, toNumber(addonsIncomeByCurrency.get(currency)) + income);
              addonsProjectedByCurrency.set(
                currency,
                toNumber(addonsProjectedByCurrency.get(currency)) + projectedAddon
              );

              if (limitToUse > 0 || count > 0) {
                addonDetails.push({
                  eventId: row.event_id,
                  currency,
                  name: `${field.label}: ${option.label}`,
                  price: option.price,
                  limit: option.limit != null ? option.limit : null,
                  consumed: count,
                  income,
                  projected: projectedAddon,
                });
              }
            }
          }
        } else if (field.type === 'checkbox' && field.price > 0) {
          const count = consumed[field.key]?.count || 0;
          const income = count * field.price;
          const limitToUse = field.limit != null ? field.limit : count > 0 ? count : 0;
          const projectedAddon = limitToUse * field.price;

          addonsIncomeByCurrency.set(currency, toNumber(addonsIncomeByCurrency.get(currency)) + income);
          addonsProjectedByCurrency.set(
            currency,
            toNumber(addonsProjectedByCurrency.get(currency)) + projectedAddon
          );

          if (limitToUse > 0 || count > 0) {
            addonDetails.push({
              eventId: row.event_id,
              currency,
              name: field.label,
              price: field.price,
              limit: field.limit != null ? field.limit : null,
              consumed: count,
              income,
              projected: projectedAddon,
            });
          }
        }
      }
    } catch {
      // Ignore schema parse errors
    }
  }

  // Enrich events with projected revenue
  for (const evt of events) {
    const buckets = projectedMap[evt.eventId] || [];
    const uniqueCurrencies = [...new Set(buckets.map((bucket) => bucket.currency))];
    evt.projectedTotalsByCurrency = buckets;
    evt.projectedMixedCurrencies = uniqueCurrencies.length > 1;
    evt.projectedRevenue = uniqueCurrencies.length > 1 ? null : buckets[0]?.amount || 0;
  }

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
    scope: eventId ? 'event' : organizationId ? 'organization' : 'superadmin',
    eventId,
    summary: {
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
    },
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
  const ticketsSold = financeRows.reduce((sum, row) => sum + (parseInt(row.tickets_sold, 10) || 0), 0);
  const ticketsPending = financeRows.reduce((sum, row) => sum + (parseInt(row.tickets_pending, 10) || 0), 0);
  const previousTicketsSold = financeRows.reduce(
    (sum, row) => sum + (parseInt(row.previous_tickets_sold, 10) || 0),
    0
  );
  const previousTicketsPending = financeRows.reduce(
    (sum, row) => sum + (parseInt(row.previous_tickets_pending, 10) || 0),
    0
  );
  const platformMoneyMetric = (currentField, previousField, source) => {
    const currentByCurrency = financeRows.map((row) => ({
      currency: String(row.currency || 'ARS').toUpperCase(),
      amount: toNumber(row[currentField]),
      ...(currentField === 'commissions_collected'
        ? {
            confirmedCount: parseInt(row.commissions_collected_count, 10) || 0,
            unknownCount: parseInt(row.commissions_collected_unknown_count, 10) || 0,
          }
        : {}),
    }));
    const previousByCurrency = financeRows.map((row) => ({
      currency: String(row.currency || 'ARS').toUpperCase(),
      amount: toNumber(row[previousField]),
    }));
    const mixedCurrencies = currentByCurrency.length > 1;
    return {
      current: mixedCurrencies ? null : currentByCurrency[0]?.amount || 0,
      previous: mixedCurrencies ? null : previousByCurrency[0]?.amount || 0,
      currency: currentByCurrency.length === 1 ? currentByCurrency[0].currency : null,
      mixedCurrencies,
      currentByCurrency,
      previousByCurrency,
      source,
    };
  };
  const organizationGroups = new Map();
  for (const row of organizationsResult.rows) {
    const existing = organizationGroups.get(row.org_id) || [];
    existing.push(row);
    organizationGroups.set(row.org_id, existing);
  }
  const organizationRows = [...organizationGroups.values()].map((rows) => {
    const first = rows[0];
    const totalVolumeByCurrency = rows.map((row) => ({
      currency: String(row.currency || 'ARS').toUpperCase(),
      amount: toNumber(row.total_volume),
    }));
    const platformRevenueByCurrency = rows.map((row) => ({
      currency: String(row.currency || 'ARS').toUpperCase(),
      amount: Number(row.platform_revenue_unknown_count || 0) ? null : toNumber(row.platform_revenue),
    }));
    const mixedCurrencies = totalVolumeByCurrency.length > 1;
    return {
      ...first,
      currency: mixedCurrencies ? null : totalVolumeByCurrency[0]?.currency || null,
      mixedCurrencies,
      totalVolume: mixedCurrencies ? null : totalVolumeByCurrency[0]?.amount || 0,
      platformRevenue: mixedCurrencies ? null : platformRevenueByCurrency[0]?.amount ?? null,
      totalVolumeByCurrency,
      platformRevenueByCurrency,
      event_count: Math.max(...rows.map((row) => parseInt(row.event_count, 10) || 0)),
    };
  });

  return {
    period: { months: periodMonths, start: periodStart, end: periodEnd, comparisonStart: previousStart },
    metrics: {
      mrr: saasMrr,
      commissionsCollected: {
        ...platformMoneyMetric(
          'commissions_collected',
          'previous_commissions_collected',
          'Comisiones de marketplace conciliadas con Mercado Pago, menos reversiones registradas.'
        ),
        confirmedCount: financeRows.reduce(
          (sum, row) => sum + (parseInt(row.commissions_collected_count, 10) || 0),
          0
        ),
        unknownCount: financeRows.reduce(
          (sum, row) => sum + (parseInt(row.commissions_collected_unknown_count, 10) || 0),
          0
        ),
      },
      commissionsReceivable: platformMoneyMetric(
        'commissions_pending',
        'previous_commissions_pending',
        'Estimación registrada para pagos pendientes; no confirma una deuda ni un ingreso.'
      ),
      processedVolume: platformMoneyMetric(
        'total_volume_paid',
        'previous_volume_paid',
        'Volumen bruto de pagos de entradas de los vendedores; no es ingreso de IdentifiKte.'
      ),
    },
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
const getOrganizationFeeBreakdown = (summary = {}, feePercent = 0) => {
  const effectiveFeePercent = Math.max(0, toNumber(feePercent));
  const grossIncome = summary.totalIncome == null ? null : toNumber(summary.totalIncome);
  const currencyBuckets = summary.totalsByCurrency || [];
  const bucketsHaveMixedCurrency = currencyBuckets.length > 1;
  const platformDeduction = grossIncome == null ? null : grossIncome * (effectiveFeePercent / 100);
  const organizerNetIncome = grossIncome == null ? null : grossIncome - platformDeduction;
  const deductionBuckets = currencyBuckets.map((bucket) => ({
    currency: bucket.currency,
    amount: (toNumber(bucket.totalIncome) * effectiveFeePercent) / 100,
  }));
  const netBuckets = currencyBuckets.map((bucket) => ({
    currency: bucket.currency,
    amount: toNumber(bucket.totalIncome) * (1 - effectiveFeePercent / 100),
  }));

  return {
    effectiveFeePercent,
    grossIncome,
    currencyBuckets,
    bucketsHaveMixedCurrency,
    platformDeduction,
    organizerNetIncome,
    deductionBuckets,
    netBuckets,
  };
};
module.exports = {
  toNumber,
  collapseCurrencyRows,
  groupRows,
  periodKey,
  normalizeMonthLabel,
  buildFinanceReport,
  buildPlatformFinanceReport,
  getOrganizationFeeBreakdown,
};
