const db = require('../config/database');
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');
const financeRepository = require('../repositories/FinanceRepository');
const exportJobQueue = require('../services/exportJobQueue');
const { AppError } = require('../middleware/errorHandler');
const { getConsumedOptions } = require('../services/registrationCore');
const { normalizeRegistrationFormSchema, calculateRegistrationTotal } = require('../services/registrationFormSchema');
const { resolveEventBillingContext } = require('../services/billing/planResolutionService');
const { getSaasMrrBreakdown } = require('../services/billing/saasMrrService');
const {
  paidRegistration,
  registrationSource,
  soldTicket,
  buyerTotal,
  identifiKteRevenue,
} = require('../services/metricsDefinitions');
const {
  MAX_EXPORT_ROWS,
  DEFAULT_EXPORT_ROWS,
  normalizeMonthLabel,
  sendFinanceExport,
} = require('../services/FinanceExportService');

const toNumber = (value) => Number.parseFloat(value || 0);
const collapseCurrencyRows = (rows, moneyFields, countFields = []) => {
  const byCurrency = new Map();
  for (const row of rows) {
    const currency = String(row.currency || 'ARS').toUpperCase();
    const bucket = byCurrency.get(currency) || { currency };
    for (const field of moneyFields) bucket[field] = toNumber(bucket[field]) + toNumber(row[field]);
    for (const field of countFields) bucket[field] = Number(bucket[field] || 0) + Number.parseInt(row[field], 10) || 0;
    byCurrency.set(currency, bucket);
  }
  const totalsByCurrency = [...byCurrency.values()].sort((a, b) => a.currency.localeCompare(b.currency));
  const mixedCurrencies = totalsByCurrency.length > 1;
  const output = { currency: totalsByCurrency.length === 1 ? totalsByCurrency[0].currency : null, mixedCurrencies, totalsByCurrency };
  for (const field of moneyFields) output[field] = mixedCurrencies ? null : (totalsByCurrency[0]?.[field] ?? 0);
  for (const field of countFields) output[field] = rows.reduce((sum, row) => sum + (Number.parseInt(row[field], 10) || 0), 0);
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
const PLATFORM_LOGO_PATH = path.join(__dirname, '../assets/identifikte-logo-fondo-oscuro.png');
const XLSX_COLORS = { background: 'FF07131A', surface: 'FF10232F', border: 'FF29404C', primary: 'FF29E0B4', secondary: 'FF8B6DFF', text: 'FFF4F8FA', muted: 'FF9CB0BA', warning: 'FFE8B74A', danger: 'FFFF7070' };
const xlsxCurrency = (currency = 'ARS') => `"${String(currency).toUpperCase()}" #,##0`;
const xlsxDate = (value) => value ? new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value)) : 'Sin actividad';
const xlsxMonth = (value) => new Intl.DateTimeFormat('es-AR', { month: 'short', year: 'numeric' }).format(new Date(value)).replace('.', '');

const periodKey = (value, unit) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return unit === 'month' ? `${year}-${month}-01` : `${year}-${month}-${day}`;
};

const buildScopeClause = (eventId, organizationId, alias = 'e') => {
  if (eventId) {
    return { clause: `WHERE ${alias}.id = $1`, params: [eventId] };
  }
  if (organizationId) {
    return { clause: `WHERE e.organization_id = $1`, params: [organizationId] };
  }
  return { clause: '', params: [] };
};

const normalizeExportQuery = (query = {}) => ({
  format: query.format === 'xlsx' ? 'xlsx' : 'csv',
  page: Math.max(1, Number(query.page) || 1),
  limit: Math.min(MAX_EXPORT_ROWS, Math.max(1, Number(query.limit) || DEFAULT_EXPORT_ROWS)),
});

const getFinanceReport = async ({ eventId = null, organizationId = null } = {}) => {
  const summaryResultRows = await financeRepository.getSummaryMetrics(eventId, organizationId);
  const monthlyResultRows = await financeRepository.getMonthlyMetrics(eventId, organizationId);
  const dailyResultRows = await financeRepository.getDailyMetrics(eventId, organizationId);
  const addonTimelineRows = await financeRepository.getAddonTimelineRecords(eventId, organizationId);
  const recentMovementRows = await financeRepository.getRecentMovements(eventId, organizationId);
  const eventsResultRows = await financeRepository.getEventMetrics(eventId, organizationId);
  const categoriesResultRows = await financeRepository.getCategoryMetrics(eventId, organizationId);

  const summary = collapseCurrencyRows(summaryResultRows || [], ['total_income', 'pending_collection', 'average_per_registration'], [
    'tickets_sold', 'tickets_paid', 'provider_tickets_sold', 'manual_tickets_sold', 'bank_transfer_tickets_sold',
    'complimentary_tickets', 'tickets_pending', 'tickets_refunded', 'check_ins',
  ]);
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
    const amount = row.addon_amount == null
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
  const events = [...groupRows(eventsResultRows, 'event_id').values()].map((rows) => ({
    ...rows[0],
    ...collapseCurrencyRows(rows, ['income', 'pending_collection', 'average_per_registration'], [
      'tickets_sold', 'tickets_paid', 'provider_tickets_sold', 'manual_tickets_sold', 'bank_transfer_tickets_sold',
      'complimentary_tickets', 'tickets_pending', 'tickets_refunded', 'check_ins',
    ]),
  })).map((row) => ({
    eventId: row.event_id,
    eventName: row.event_name,
    eventSlug: row.event_slug,
    eventStatus: row.event_status,
    eventDate: row.event_date,
    currency: row.currency,
    mixedCurrencies: row.mixedCurrencies,
    totalsByCurrency: row.totalsByCurrency.map((bucket) => ({ currency: bucket.currency, income: bucket.income, pendingCollection: bucket.pending_collection, averagePerRegistration: bucket.average_per_registration })),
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
    averagePerRegistration: row.average_per_registration == null ? null : toNumber(row.average_per_registration),
  }));

  const monthly = [...groupRows(monthlyResultRows, 'month_start').values()].map((rows) => {
    const row = rows[0];
    const addonBuckets = addonsByMonth.get(periodKey(row.month_start, 'month')) || new Map();
    const withAddons = rows.map((item) => ({ ...item, addons_income: addonBuckets.get(String(item.currency || 'ARS').toUpperCase()) || 0 }));
    const aggregate = collapseCurrencyRows(withAddons, ['income', 'pending_collection', 'net_movement', 'refunded_amount', 'opening_balance', 'addons_income'], ['ledger_entry_count']);
    return ({
    month: row.month_start,
    label: normalizeMonthLabel(row.month_start),
    ...aggregate,
    income: aggregate.income,
    pendingCollection: aggregate.pending_collection,
    totalsByCurrency: aggregate.totalsByCurrency.map((bucket) => ({ currency: bucket.currency, income: bucket.income, pendingCollection: bucket.pending_collection, netMovement: bucket.net_movement, refundedAmount: bucket.refunded_amount, openingBalance: bucket.opening_balance, addonsIncome: bucket.addons_income })),
    netMovement: aggregate.net_movement == null ? null : toNumber(aggregate.net_movement),
    refundedAmount: aggregate.refunded_amount == null ? null : toNumber(aggregate.refunded_amount),
    addonsIncome: aggregate.addons_income == null ? null : toNumber(aggregate.addons_income),
    openingBalance: aggregate.opening_balance == null ? null : toNumber(aggregate.opening_balance),
    ticketsSold: rows.reduce((sum, item) => sum + (Number.parseInt(item.tickets_sold, 10) || 0), 0),
    providerTicketsSold: rows.reduce((sum, item) => sum + (Number.parseInt(item.provider_tickets_sold, 10) || 0), 0),
    manualTicketsSold: rows.reduce((sum, item) => sum + (Number.parseInt(item.manual_tickets_sold, 10) || 0), 0),
    complimentaryTickets: rows.reduce((sum, item) => sum + (Number.parseInt(item.complimentary_tickets, 10) || 0), 0),
    ticketsPending: rows.reduce((sum, item) => sum + (Number.parseInt(item.tickets_pending, 10) || 0), 0),
  });
  });

  const daily = [...groupRows(dailyResultRows, 'day_start').values()].map((rows) => {
    const row = rows[0];
    const addonBuckets = addonsByDay.get(periodKey(row.day_start, 'day')) || new Map();
    const withAddons = rows.map((item) => ({ ...item, addons_income: addonBuckets.get(String(item.currency || 'ARS').toUpperCase()) || 0 }));
    const aggregate = collapseCurrencyRows(withAddons, ['income', 'net_movement', 'refunded_amount', 'opening_balance', 'addons_income'], ['ledger_entry_count']);
    return ({
    day: row.day_start,
    ...aggregate,
    totalsByCurrency: aggregate.totalsByCurrency.map((bucket) => ({ currency: bucket.currency, income: bucket.income, netMovement: bucket.net_movement, refundedAmount: bucket.refunded_amount, openingBalance: bucket.opening_balance, addonsIncome: bucket.addons_income })),
    netMovement: aggregate.net_movement,
    refundedAmount: aggregate.refunded_amount,
    addonsIncome: aggregate.addons_income,
    openingBalance: aggregate.opening_balance,
  });
  });

  const ticketCategories = [...groupRows(categoriesResultRows, 'ticket_category').values()].map((rows) => ({
    ...rows[0],
    ...collapseCurrencyRows(rows, ['income', 'average_price'], ['tickets_sold', 'tickets_paid', 'provider_tickets_sold', 'manual_tickets_sold', 'complimentary_tickets', 'tickets_pending']),
  })).map((row) => ({
    ticketCategory: row.ticket_category,
    currency: row.currency,
    mixedCurrencies: row.mixedCurrencies,
    totalsByCurrency: row.totalsByCurrency.map((bucket) => ({ currency: bucket.currency, income: bucket.income, averagePrice: bucket.average_price })),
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
  const projectedResultRows = await financeRepository.getProjectedMetrics(eventId, organizationId);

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
      const consumed = await getConsumedOptions(db, row.event_id);
      
      for (const field of schema.fields) {
        if (['select', 'radio'].includes(field.type)) {
          for (const option of (field.options || [])) {
            if (option.price > 0) {
              const count = consumed[field.key]?.[option.value] || 0;
              const income = count * option.price;
              const limitToUse = option.limit != null ? option.limit : (count > 0 ? count : 0);
              const projectedAddon = limitToUse * option.price;
              
              addonsIncomeByCurrency.set(currency, toNumber(addonsIncomeByCurrency.get(currency)) + income);
              addonsProjectedByCurrency.set(currency, toNumber(addonsProjectedByCurrency.get(currency)) + projectedAddon);
              
              if (limitToUse > 0 || count > 0) {
                addonDetails.push({
                  eventId: row.event_id,
                  currency,
                   name: `${field.label}: ${option.label}`,
                   price: option.price,
                   limit: option.limit != null ? option.limit : null,
                   consumed: count,
                   income,
                   projected: projectedAddon
                });
              }
            }
          }
        } else if (field.type === 'checkbox' && field.price > 0) {
           const count = consumed[field.key]?.count || 0;
           const income = count * field.price;
           const limitToUse = field.limit != null ? field.limit : (count > 0 ? count : 0);
           const projectedAddon = limitToUse * field.price;
           
           addonsIncomeByCurrency.set(currency, toNumber(addonsIncomeByCurrency.get(currency)) + income);
           addonsProjectedByCurrency.set(currency, toNumber(addonsProjectedByCurrency.get(currency)) + projectedAddon);
           
           if (limitToUse > 0 || count > 0) {
             addonDetails.push({
                eventId: row.event_id,
                currency,
                name: field.label,
                price: field.price,
                limit: field.limit != null ? field.limit : null,
                consumed: count,
                income,
                projected: projectedAddon
             });
           }
        }
      }
    } catch (err) {
      // Ignore schema parse errors
    }
  }

  // Enrich events with projected revenue
  for (const evt of events) {
    const buckets = projectedMap[evt.eventId] || [];
    const uniqueCurrencies = [...new Set(buckets.map((bucket) => bucket.currency))];
    evt.projectedTotalsByCurrency = buckets;
    evt.projectedMixedCurrencies = uniqueCurrencies.length > 1;
    evt.projectedRevenue = uniqueCurrencies.length > 1 ? null : (buckets[0]?.amount || 0);
  }

  const projectedTotalsByCurrency = [...projectedByCurrency].sort(([a], [b]) => a.localeCompare(b)).map(([currency, amount]) => ({ currency, amount }));
  const addonIncomeTotalsByCurrency = [...addonsIncomeByCurrency].sort(([a], [b]) => a.localeCompare(b)).map(([currency, amount]) => ({ currency, amount }));
  const addonProjectedTotalsByCurrency = [...addonsProjectedByCurrency].sort(([a], [b]) => a.localeCompare(b)).map(([currency, amount]) => ({ currency, amount }));
  const incomeCurrencies = new Set(addonIncomeTotalsByCurrency.map((row) => row.currency));
  const projectedAddonCurrencies = new Set(addonProjectedTotalsByCurrency.map((row) => row.currency));
  const summaryCurrencyCount = new Set(summary.totalsByCurrency.map((row) => row.currency)).size;
  const totalProjectedRevenue = projectedTotalsByCurrency.length > 1 ? null : (projectedTotalsByCurrency[0]?.amount || 0);
  const addonsIncome = incomeCurrencies.size > 1 ? null : (addonIncomeTotalsByCurrency[0]?.amount || 0);
  const addonsProjected = projectedAddonCurrencies.size > 1 ? null : (addonProjectedTotalsByCurrency[0]?.amount || 0);

  return {
    scope: eventId ? 'event' : (organizationId ? 'organization' : 'superadmin'),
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
      averagePerRegistration: summary.average_per_registration == null ? null : toNumber(summary.average_per_registration),
      attendanceRate: Number.parseInt(summary.tickets_paid, 10) > 0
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
      details: addonDetails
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

const getEventFinanceDashboard = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const report = await getFinanceReport({ eventId });
    
    // Inject currency from organization
    const orgRes = await db.query(
      `SELECT o.currency
       FROM organizations o 
       JOIN events e ON e.organization_id = o.id 
       WHERE e.id = $1`,
      [eventId]
    );
    const billingContext = await resolveEventBillingContext(eventId);
    report.summary.defaultCurrency = orgRes.rows[0]?.currency || 'ARS';
    report.summary.feePercent = billingContext.feePercent;
    
    res.json({ success: true, data: report });
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    next(err);
  }
};

const getSuperadminFinanceDashboard = async (req, res, next) => {
  try {
    const report = await getFinanceReport();
    res.json({ success: true, data: report });
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    next(err);
  }
};

const buildSuperadminPlatformDashboard = async (query = {}) => {
    const periodMonths = Number(query.period || 12);
    const periodEnd = new Date();
    const periodStart = new Date(Date.UTC(periodEnd.getUTCFullYear(), periodEnd.getUTCMonth() - (periodMonths - 1), 1));
    const previousStart = new Date(periodStart);
    previousStart.setUTCMonth(previousStart.getUTCMonth() - periodMonths);

    const params = [periodStart, periodEnd, previousStart];
    const organizationConditions = [
      "o.deleted_at IS NULL",
      "o.name <> 'Default Organization'",
      '$1::timestamp IS NOT NULL',
      '$2::timestamp IS NOT NULL',
      '$3::timestamp IS NOT NULL',
    ];
    if (query.organizationId) {
      params.push(query.organizationId);
      organizationConditions.push(`o.id = $${params.length}`);
    }
    if (query.search) {
      params.push(`%${query.search}%`);
      organizationConditions.push(`o.name ILIKE $${params.length}`);
    }
    const organizationWhere = organizationConditions.join(' AND ');
    const confirmedMarketplaceFee = (alias = 'provider_fee') => `(
      ${alias}.provider_status = 'approved' AND ${alias}.discrepancies = '[]'::jsonb
      AND ${alias}.marketplace_fee_confirmed IS NOT NULL
      AND (${alias}.marketplace_fee_status = 'confirmed'
        OR (${alias}.marketplace_fee_status IN ('partially_reversed','reversed') AND ${alias}.marketplace_fee_reversed IS NOT NULL))
    )`;

    const [financeResult, countsResult, monthlyResult, planResult, alertsResult, organizationsResult, alertDetailsResult, saasMrr] = await Promise.all([
      db.query(`
        SELECT
          COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
          COALESCE(SUM(provider_fee.marketplace_fee_confirmed - COALESCE(provider_fee.marketplace_fee_reversed,0)) FILTER (
            WHERE ${paidRegistration('r')} AND ${registrationSource('r','e')} = 'provider'
              AND ${confirmedMarketplaceFee()}
              AND COALESCE(r.paid_at, r.created_at) >= $1 AND COALESCE(r.paid_at, r.created_at) < $2
          ), 0) AS commissions_collected,
          COUNT(*) FILTER (WHERE ${paidRegistration('r')} AND ${registrationSource('r','e')} = 'provider'
            AND ${confirmedMarketplaceFee()}
            AND COALESCE(r.paid_at, r.created_at) >= $1 AND COALESCE(r.paid_at, r.created_at) < $2) AS commissions_collected_count,
          COUNT(*) FILTER (WHERE ${paidRegistration('r')} AND ${registrationSource('r','e')} = 'provider'
            AND NOT COALESCE(${confirmedMarketplaceFee()}, FALSE)
            AND COALESCE(r.paid_at, r.created_at) >= $1 AND COALESCE(r.paid_at, r.created_at) < $2) AS commissions_collected_unknown_count,
          COALESCE(SUM(provider_fee.marketplace_fee_confirmed - COALESCE(provider_fee.marketplace_fee_reversed,0)) FILTER (
            WHERE ${paidRegistration('r')} AND ${registrationSource('r','e')} = 'provider'
              AND ${confirmedMarketplaceFee()}
              AND COALESCE(r.paid_at, r.created_at) >= $3 AND COALESCE(r.paid_at, r.created_at) < $1
          ), 0) AS previous_commissions_collected,
          COALESCE(SUM(r.identifikte_fee_amount) FILTER (
            WHERE r.payment_status = 'pending' AND r.identifikte_fee_amount IS NOT NULL
              AND ${registrationSource('r','e')} = 'provider' AND r.created_at >= $1 AND r.created_at < $2
          ), 0) AS commissions_pending,
          COALESCE(SUM(r.identifikte_fee_amount) FILTER (
            WHERE r.payment_status = 'pending' AND r.identifikte_fee_amount IS NOT NULL
              AND ${registrationSource('r','e')} = 'provider' AND r.created_at >= $3 AND r.created_at < $1
          ), 0) AS previous_commissions_pending,
          COALESCE(SUM(${buyerTotal('r')}) FILTER (
            WHERE ${paidRegistration('r')} AND COALESCE(r.paid_at, r.created_at) >= $1 AND COALESCE(r.paid_at, r.created_at) < $2
          ), 0) AS total_volume_paid,
          COALESCE(SUM(${buyerTotal('r')}) FILTER (
            WHERE ${paidRegistration('r')} AND COALESCE(r.paid_at, r.created_at) >= $3 AND COALESCE(r.paid_at, r.created_at) < $1
          ), 0) AS previous_volume_paid,
          COUNT(*) FILTER (
            WHERE ${soldTicket('r')} AND COALESCE(r.paid_at, r.created_at) >= $1 AND COALESCE(r.paid_at, r.created_at) < $2
          ) AS tickets_sold,
          COUNT(*) FILTER (
            WHERE ${soldTicket('r')} AND COALESCE(r.paid_at, r.created_at) >= $3 AND COALESCE(r.paid_at, r.created_at) < $1
          ) AS previous_tickets_sold,
          COUNT(*) FILTER (
            WHERE r.payment_status = 'pending' AND ${buyerTotal('r')} > 0 AND r.created_at >= $1 AND r.created_at < $2
          ) AS tickets_pending,
          COUNT(*) FILTER (
            WHERE r.payment_status = 'pending' AND ${buyerTotal('r')} > 0 AND r.created_at >= $3 AND r.created_at < $1
          ) AS previous_tickets_pending
        FROM registrations r
        INNER JOIN events e ON e.id = r.event_id
        INNER JOIN organizations o ON o.id = e.organization_id
        LEFT JOIN plans p ON p.id = o.active_plan_id
        LEFT JOIN LATERAL (
          SELECT s.provider_status, s.marketplace_fee_confirmed, s.marketplace_fee_reversed, s.marketplace_fee_status, s.discrepancies
          FROM payment_provider_snapshots s WHERE s.registration_id=r.id AND s.organization_id=o.id
          ORDER BY s.checked_at DESC LIMIT 1
        ) provider_fee ON TRUE
        WHERE ${organizationWhere}
        GROUP BY 1
        ORDER BY 1
      `, params),
      db.query(`
        SELECT
          COUNT(DISTINCT o.id) FILTER (
            WHERE COALESCE(o.status, 'active') = 'active' AND o.created_at < $2
          ) AS active_organizations,
          COUNT(DISTINCT o.id) FILTER (
            WHERE COALESCE(o.status, 'active') = 'active' AND o.created_at < $1
          ) AS previous_active_organizations,
          COUNT(DISTINCT e.id) FILTER (
            WHERE e.status = 'active' AND e.created_at < $2
          ) AS active_events,
          COUNT(DISTINCT e.id) FILTER (
            WHERE e.status = 'active' AND e.created_at < $1
          ) AS previous_active_events,
          COUNT(DISTINCT e.id) AS total_events
        FROM organizations o
        LEFT JOIN events e ON e.organization_id = o.id
        WHERE ${organizationWhere}
      `, params),
      db.query(`
        WITH months AS (
          SELECT generate_series(date_trunc('month', $1::timestamp), date_trunc('month', $2::timestamp), interval '1 month') AS month_start
        ), monthly_data AS (
          SELECT
            date_trunc('month', COALESCE(r.paid_at, r.created_at)) AS month_start,
            COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
            COALESCE(SUM(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS volume,
            COALESCE(SUM(provider_fee.marketplace_fee_confirmed - COALESCE(provider_fee.marketplace_fee_reversed,0)) FILTER (
              WHERE ${paidRegistration('r')} AND ${registrationSource('r','e')} = 'provider'
                AND ${confirmedMarketplaceFee()}), 0) AS commissions
          FROM registrations r
          INNER JOIN events e ON e.id = r.event_id
          INNER JOIN organizations o ON o.id = e.organization_id
          LEFT JOIN plans p ON p.id = o.active_plan_id
          LEFT JOIN LATERAL (
            SELECT s.provider_status, s.marketplace_fee_confirmed, s.marketplace_fee_reversed, s.marketplace_fee_status, s.discrepancies
            FROM payment_provider_snapshots s WHERE s.registration_id=r.id AND s.organization_id=o.id
            ORDER BY s.checked_at DESC LIMIT 1
          ) provider_fee ON TRUE
          WHERE ${organizationWhere}
            AND COALESCE(r.paid_at, r.created_at) >= $1
            AND COALESCE(r.paid_at, r.created_at) < $2
          GROUP BY 1, 2
        )
        SELECT m.month_start, d.currency, COALESCE(d.volume, 0) AS volume, COALESCE(d.commissions, 0) AS commissions
        FROM months m
        LEFT JOIN monthly_data d ON d.month_start = m.month_start
        ORDER BY m.month_start, d.currency
      `, params),
      db.query(`
        SELECT p.id AS plan_id, p.name AS plan_name, p.billing_mode,
          COUNT(DISTINCT o.id) AS organizations
        FROM plans p
        LEFT JOIN organizations o ON o.active_plan_id = p.id
          AND ${organizationWhere}
        GROUP BY p.id, p.name
        ORDER BY CASE p.name WHEN 'Standard' THEN 1 WHEN 'Starter' THEN 1 WHEN 'Pro' THEN 2 WHEN 'Enterprise' THEN 3 ELSE 4 END, p.name
      `, params),
      db.query(`
        SELECT
          COUNT(DISTINCT i.id) FILTER (WHERE i.status <> 'paid' AND COALESCE(i.billing_period_end, i.created_at + interval '30 days') < NOW()) AS overdue_invoices,
          COUNT(DISTINCT s.id) FILTER (WHERE s.status = 'active' AND s.current_period_end BETWEEN NOW() AND NOW() + interval '30 days') AS upcoming_renewals,
          COUNT(DISTINCT pay.id) FILTER (WHERE pay.metadata->>'checkout_state' = 'reconciliation_required') AS pending_reconciliations,
          COUNT(DISTINCT pay.id) FILTER (WHERE pay.status = 'failed' AND pay.created_at >= $1 AND pay.created_at < $2) AS failed_payments
        FROM organizations o
        LEFT JOIN subscriptions s ON s.organization_id = o.id
        LEFT JOIN invoices i ON i.organization_id = o.id
        LEFT JOIN payments pay ON pay.organization_id = o.id
        WHERE ${organizationWhere}
      `, params),
      db.query(`
        WITH performance AS (
          SELECT
            o.id AS org_id, o.name AS org_name, COALESCE(o.status, 'active') AS org_status,
            COALESCE(p.name, 'Sin plan') AS plan_name,
            COALESCE((p.limits->>'marketplace_fee_percent')::numeric, 0) AS fee_percent,
            COUNT(DISTINCT e.id) AS event_count,
            COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
            COALESCE(SUM(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS total_volume,
            SUM(provider_fee.marketplace_fee_confirmed - COALESCE(provider_fee.marketplace_fee_reversed,0)) FILTER (
              WHERE ${paidRegistration('r')} AND ${registrationSource('r','e')} = 'provider' AND ${confirmedMarketplaceFee()}
            ) AS platform_revenue,
            COUNT(*) FILTER (WHERE ${paidRegistration('r')} AND ${registrationSource('r','e')} = 'provider' AND NOT COALESCE(${confirmedMarketplaceFee()}, FALSE)) AS platform_revenue_unknown_count,
            GREATEST(
              o.updated_at,
              COALESCE(MAX(e.updated_at), o.updated_at),
              COALESCE(MAX(r.updated_at), o.updated_at),
              COALESCE((SELECT MAX(a.timestamp) FROM audit_logs a WHERE a.organization_id = o.id), o.updated_at),
              COALESCE((SELECT MAX(el.created_at) FROM email_logs el WHERE el.organization_id = o.id), o.updated_at),
              COALESCE((SELECT MAX(pay.created_at) FROM payments pay WHERE pay.organization_id = o.id), o.updated_at)
            ) AS last_activity,
            CASE
              WHEN EXISTS (SELECT 1 FROM invoices i WHERE i.organization_id = o.id AND i.status <> 'paid' AND COALESCE(i.billing_period_end, i.created_at + interval '30 days') < NOW()) THEN 'overdue'
              WHEN EXISTS (SELECT 1 FROM payments pay WHERE pay.organization_id = o.id AND pay.status = 'failed' AND pay.created_at >= $1) THEN 'failed'
              WHEN EXISTS (SELECT 1 FROM invoices i WHERE i.organization_id = o.id AND i.status <> 'paid') THEN 'pending'
              ELSE 'current'
            END AS billing_status
          FROM organizations o
          LEFT JOIN plans p ON p.id = o.active_plan_id
          LEFT JOIN events e ON e.organization_id = o.id
          LEFT JOIN registrations r ON r.event_id = e.id
            AND COALESCE(r.paid_at, r.created_at) >= $1 AND COALESCE(r.paid_at, r.created_at) < $2
          LEFT JOIN LATERAL (
            SELECT s.provider_status, s.marketplace_fee_confirmed, s.marketplace_fee_reversed, s.marketplace_fee_status, s.discrepancies
            FROM payment_provider_snapshots s WHERE s.registration_id=r.id AND s.organization_id=o.id
            ORDER BY s.checked_at DESC LIMIT 1
          ) provider_fee ON TRUE
          WHERE ${organizationWhere}
          GROUP BY o.id, o.name, o.status, o.updated_at, p.name, p.limits, 7
        )
        SELECT * FROM performance
        ${query.billingStatus ? `WHERE billing_status = $${params.length + 1}` : ''}
        ORDER BY total_volume DESC, org_name ASC
      `, query.billingStatus ? [...params, query.billingStatus] : params),
      db.query(`
        SELECT * FROM (
          SELECT
            'overdue'::text AS type,
            i.id,
            o.id AS org_id,
            o.name AS org_name,
            COALESCE(p.name, 'Sin plan') AS plan_name,
            i.amount,
            i.currency,
            (i.currency IS NULL) AS currency_unavailable,
            COALESCE(i.billing_period_end, i.created_at + interval '30 days') AS effective_at,
            i.status
          FROM invoices i
          INNER JOIN organizations o ON o.id = i.organization_id
          LEFT JOIN plans p ON p.id = o.active_plan_id
          WHERE ${organizationWhere}
            AND i.status <> 'paid'
            AND COALESCE(i.billing_period_end, i.created_at + interval '30 days') < NOW()

          UNION ALL

          SELECT
            'renewal'::text AS type,
            s.id,
            o.id AS org_id,
            o.name AS org_name,
            COALESCE(p.name, 'Sin plan') AS plan_name,
            COALESCE(p.price, 0) AS amount,
            NULL::text AS currency,
            TRUE AS currency_unavailable,
            s.current_period_end AS effective_at,
            s.status
          FROM subscriptions s
          INNER JOIN organizations o ON o.id = s.organization_id
          LEFT JOIN plans p ON p.id = s.plan_id
          WHERE ${organizationWhere}
            AND s.status = 'active'
            AND s.current_period_end BETWEEN NOW() AND NOW() + interval '30 days'

          UNION ALL

          SELECT
            'reconciliation'::text AS type,
            pay.id,
            o.id AS org_id,
            o.name AS org_name,
            COALESCE(p.name, 'Sin plan') AS plan_name,
            pay.amount,
            pay.currency,
            FALSE AS currency_unavailable,
            pay.created_at AS effective_at,
            pay.status
          FROM payments pay
          INNER JOIN organizations o ON o.id = pay.organization_id
          LEFT JOIN plans p ON p.id = o.active_plan_id
          WHERE ${organizationWhere}
            AND pay.metadata->>'checkout_state' = 'reconciliation_required'

          UNION ALL

          SELECT
            'failed'::text AS type,
            pay.id,
            o.id AS org_id,
            o.name AS org_name,
            COALESCE(p.name, 'Sin plan') AS plan_name,
            pay.amount,
            pay.currency,
            FALSE AS currency_unavailable,
            pay.created_at AS effective_at,
            pay.status
          FROM payments pay
          INNER JOIN organizations o ON o.id = pay.organization_id
          LEFT JOIN plans p ON p.id = o.active_plan_id
          WHERE ${organizationWhere}
            AND pay.status = 'failed'
            AND pay.created_at >= $1
            AND pay.created_at < $2
        ) AS financial_attention
        ORDER BY effective_at ASC
        LIMIT 100
      `, params),
      getSaasMrrBreakdown({ organizationId: query.organizationId, search: query.search }),
    ]);

    const financeRows = financeResult.rows || [];
    const counts = countsResult.rows[0] || {};
    const alerts = alertsResult.rows[0] || {};
    const ticketsSold = financeRows.reduce((sum, row) => sum + (parseInt(row.tickets_sold, 10) || 0), 0);
    const ticketsPending = financeRows.reduce((sum, row) => sum + (parseInt(row.tickets_pending, 10) || 0), 0);
    const previousTicketsSold = financeRows.reduce((sum, row) => sum + (parseInt(row.previous_tickets_sold, 10) || 0), 0);
    const previousTicketsPending = financeRows.reduce((sum, row) => sum + (parseInt(row.previous_tickets_pending, 10) || 0), 0);
    const platformMoneyMetric = (currentField, previousField, source) => {
      const currentByCurrency = financeRows.map((row) => ({
        currency: String(row.currency || 'ARS').toUpperCase(),
        amount: toNumber(row[currentField]),
        ...(currentField === 'commissions_collected' ? {
          confirmedCount: parseInt(row.commissions_collected_count, 10) || 0,
          unknownCount: parseInt(row.commissions_collected_unknown_count, 10) || 0,
        } : {}),
      }));
      const previousByCurrency = financeRows.map((row) => ({ currency: String(row.currency || 'ARS').toUpperCase(), amount: toNumber(row[previousField]) }));
      const mixedCurrencies = currentByCurrency.length > 1;
      return {
        current: mixedCurrencies ? null : (currentByCurrency[0]?.amount || 0),
        previous: mixedCurrencies ? null : (previousByCurrency[0]?.amount || 0),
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
      const totalVolumeByCurrency = rows.map((row) => ({ currency: String(row.currency || 'ARS').toUpperCase(), amount: toNumber(row.total_volume) }));
      const platformRevenueByCurrency = rows.map((row) => ({ currency: String(row.currency || 'ARS').toUpperCase(), amount: Number(row.platform_revenue_unknown_count || 0) ? null : toNumber(row.platform_revenue) }));
      const mixedCurrencies = totalVolumeByCurrency.length > 1;
      return {
        ...first,
        currency: mixedCurrencies ? null : totalVolumeByCurrency[0]?.currency || null,
        mixedCurrencies,
        totalVolume: mixedCurrencies ? null : (totalVolumeByCurrency[0]?.amount || 0),
        platformRevenue: mixedCurrencies ? null : (platformRevenueByCurrency[0]?.amount ?? null),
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
            ...platformMoneyMetric('commissions_collected', 'previous_commissions_collected', 'Comisiones de marketplace conciliadas con Mercado Pago, menos reversiones registradas.'),
            confirmedCount: financeRows.reduce((sum, row) => sum + (parseInt(row.commissions_collected_count, 10) || 0), 0),
            unknownCount: financeRows.reduce((sum, row) => sum + (parseInt(row.commissions_collected_unknown_count, 10) || 0), 0),
          },
          commissionsReceivable: platformMoneyMetric('commissions_pending', 'previous_commissions_pending', 'Estimación registrada para pagos pendientes; no confirma una deuda ni un ingreso.'),
          processedVolume: platformMoneyMetric('total_volume_paid', 'previous_volume_paid', 'Volumen bruto de pagos de entradas de los vendedores; no es ingreso de IdentifiKte.'),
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
          paymentRate: ticketsSold + ticketsPending > 0 ? (ticketsSold / (ticketsSold + ticketsPending)) * 100 : 0,
          previousPaymentRate: previousTicketsSold + previousTicketsPending > 0
            ? (previousTicketsSold / (previousTicketsSold + previousTicketsPending)) * 100
            : null,
        },
        alerts: {
          overdueInvoices: parseInt(alerts.overdue_invoices, 10) || 0,
          upcomingRenewals: parseInt(alerts.upcoming_renewals, 10) || 0,
          pendingReconciliations: parseInt(alerts.pending_reconciliations, 10) || 0,
          failedPayments: parseInt(alerts.failed_payments, 10) || 0,
        },
        alertDetails: alertDetailsResult.rows.map(row => ({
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
        monthly: monthlyResult.rows.filter((row) => row.currency).map(row => ({
          month: row.month_start,
          currency: String(row.currency).toUpperCase(),
          label: normalizeMonthLabel(row.month_start),
          commissions: toNumber(row.commissions),
          volume: toNumber(row.volume),
        })),
        planDistribution: planResult.rows.map(row => {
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
        organizations: organizationRows.map(row => ({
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

// GET /api/superadmin/platform-dashboard
const getSuperadminPlatformDashboard = async (req, res, next) => {
  try {
    res.json({ success: true, data: await buildSuperadminPlatformDashboard(req.query) });
  } catch (err) {
    next(err);
  }
};

const styleWorkbookSheet = (sheet) => {
  sheet.views = [{ showGridLines: false, state: 'frozen', ySplit: 1 }];
  sheet.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.25, right: 0.25, top: 0.35, bottom: 0.35, header: 0.15, footer: 0.15 } };
  sheet.properties.defaultRowHeight = 20;
};
const fillRange = (sheet, range, color) => sheet.getCell(range).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
const styleCell = (cell, options = {}) => {
  cell.font = { name: 'Aptos', size: 10, color: { argb: XLSX_COLORS.text }, ...(options.font || {}) };
  cell.alignment = { vertical: 'middle', ...(options.alignment || {}) };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: options.fill || XLSX_COLORS.surface } };
  cell.border = options.border || { top: { style: 'thin', color: { argb: XLSX_COLORS.border } }, left: { style: 'thin', color: { argb: XLSX_COLORS.border } }, bottom: { style: 'thin', color: { argb: XLSX_COLORS.border } }, right: { style: 'thin', color: { argb: XLSX_COLORS.border } } };
};
const billingLabel = (status) => ({ current: 'Al día', pending: 'Pendiente', overdue: 'Vencido', failed: 'Con fallos' }[status] || status || '-');

const buildPlatformReportWorkbook = (report) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'IdentifiKte'; workbook.company = 'IdentifiKte'; workbook.subject = 'Reporte operativo y comercial de plataforma'; workbook.created = new Date();
  const summary = workbook.addWorksheet('Resumen');
  styleWorkbookSheet(summary);
  summary.columns = Array.from({ length: 14 }, (_, index) => ({ width: index === 0 ? 4 : index === 13 ? 4 : 15 }));
  for (let row = 1; row <= 38; row += 1) for (let col = 1; col <= 14; col += 1) fillRange(summary, `${String.fromCharCode(64 + col)}${row}`, XLSX_COLORS.background);
  if (fs.existsSync(PLATFORM_LOGO_PATH)) { const logoId = workbook.addImage({ filename: PLATFORM_LOGO_PATH, extension: 'png' }); summary.addImage(logoId, { tl: { col: 1.1, row: 1.1 }, ext: { width: 216, height: 54 } }); }
  summary.mergeCells('E2:M3'); summary.getCell('E2').value = 'Reporte de IdentifiKte'; styleCell(summary.getCell('E2'), { fill: XLSX_COLORS.background, font: { size: 28, bold: true }, alignment: { vertical: 'bottom' } });
  summary.mergeCells('E4:M4'); summary.getCell('E4').value = `Últimos ${report.period.months} meses · actualizado el ${xlsxDate(new Date())}`; styleCell(summary.getCell('E4'), { fill: XLSX_COLORS.background, font: { size: 12, color: { argb: XLSX_COLORS.muted } } });
  summary.mergeCells('E5:M5'); summary.getCell('E5').value = 'Preparado para: Superadministración'; styleCell(summary.getCell('E5'), { fill: XLSX_COLORS.background, font: { size: 12, bold: true, color: { argb: XLSX_COLORS.primary } } });
  const metricCards = [
    ['B8:D11', 'MRR verificable', report.metrics.mrr, null, `Renovaciones pagadas · ${report.metrics.mrr.unverifiedSubscriptions} sin comprobante · ${report.metrics.mrr.expiredSubscriptions} vencidas`],
    ['E8:G11', 'Comisiones confirmadas', report.metrics.commissionsCollected, null, 'Conciliadas con MP; no implica liquidación'],
    ['H8:J11', 'Volumen de clientes', report.metrics.processedVolume, null, 'Ventas de organizadores; no es ingreso propio'],
    ['K8:M11', 'Organizaciones activas', report.platform.activeOrganizations, null, 'Cuentas con actividad'],
  ];
  const metricDisplay = (label, metric, fallbackCurrency) => {
    if (metric?.activeSubscriptions === 0) return metric.expiredSubscriptions > 0 ? 'Sin suscripciones vigentes' : 'Sin suscripciones de pago';
    if (metric?.verifiedSubscriptions === 0 && metric?.unverifiedSubscriptions > 0) return 'Sin cobros verificables';
    if (metric?.mixedCurrencies) return (metric.currentByCurrency || []).map((row) => `${new Intl.NumberFormat('es-AR', { style: 'currency', currency: row.currency, maximumFractionDigits: metric.activeSubscriptions !== undefined ? 2 : 0 }).format(row.amount)} ${row.currency}`).join(' · ') || '—';
    const value = typeof metric === 'object' && metric !== null ? metric.current : metric;
    const currency = typeof metric === 'object' && metric !== null ? metric.currency : fallbackCurrency;
    return currency ? new Intl.NumberFormat('es-AR', { style: 'currency', currency, maximumFractionDigits: metric?.activeSubscriptions !== undefined ? 2 : 0 }).format(value || 0) : String(value || 0);
  };
  metricCards.forEach(([range, label, value, currency, source]) => { const [start, end] = range.split(':'); const startCell = summary.getCell(start); summary.mergeCells(range); startCell.value = { richText: [{ text: `${label}\n`, font: { size: 11, color: { argb: XLSX_COLORS.muted }, bold: true } }, { text: metricDisplay(label, value, currency), font: { size: 21, bold: true, color: { argb: XLSX_COLORS.primary } } }, { text: `\n${source}${value?.mixedCurrencies ? ' · importes separados por moneda' : ''}`, font: { size: 9, color: { argb: XLSX_COLORS.muted } } }] }; styleCell(startCell, { fill: XLSX_COLORS.surface, alignment: { wrapText: true, indent: 1 } }); const [, startRow] = start.match(/([A-Z]+)(\d+)/); const [, endRow] = end.match(/([A-Z]+)(\d+)/); for (let row = Number(startRow); row <= Number(endRow); row += 1) summary.getRow(row).height = 22; });
  summary.mergeCells('B13:M13'); summary.getCell('B13').value = 'Recurrencia, comisiones y actividad de clientes'; styleCell(summary.getCell('B13'), { fill: XLSX_COLORS.surface, font: { size: 16, bold: true } });
  summary.mergeCells('B14:M14'); summary.getCell('B14').value = 'El volumen de entradas es de los organizadores. Los importes no se convierten ni se suman entre monedas.'; styleCell(summary.getCell('B14'), { fill: XLSX_COLORS.surface, font: { size: 10, color: { argb: XLSX_COLORS.muted } } });
  summary.mergeCells('B29:M29'); summary.getCell('B29').value = 'El detalle completo y los datos fuente se incluyen en las pestañas Organizaciones, Mensual y Atención.'; styleCell(summary.getCell('B29'), { fill: XLSX_COLORS.background, font: { italic: true, color: { argb: XLSX_COLORS.muted } } });
  summary.mergeCells('B32:M32'); summary.getCell('B32').value = 'IdentifiKte · Datos que conectan oportunidades'; styleCell(summary.getCell('B32'), { fill: XLSX_COLORS.background, font: { size: 10, bold: true, color: { argb: XLSX_COLORS.primary } }, alignment: { horizontal: 'right' } });

  const organizations = workbook.addWorksheet('Organizaciones'); styleWorkbookSheet(organizations);
  organizations.columns = [{ width: 28 }, { width: 17 }, { width: 12 }, { width: 12 }, { width: 20 }, { width: 18 }, { width: 18 }, { width: 16 }, { width: 21 }];
  organizations.mergeCells('A1:I2'); organizations.getCell('A1').value = 'Rendimiento por organización'; styleCell(organizations.getCell('A1'), { fill: XLSX_COLORS.background, font: { size: 20, bold: true, color: { argb: XLSX_COLORS.primary } } });
  organizations.getCell('A3').value = `Período: últimos ${report.period.months} meses`; styleCell(organizations.getCell('A3'), { fill: XLSX_COLORS.background, font: { color: { argb: XLSX_COLORS.muted } } });
  const orgHeaders = ['Organización', 'Plan', 'Eventos', 'Moneda', 'Comisión confirmada', 'Volumen vendedor', 'Estado de cobro', 'Estado', 'Última actividad']; const orgHeader = organizations.addRow(orgHeaders); orgHeader.height = 26; orgHeader.eachCell((cell) => styleCell(cell, { fill: 'FF173447', font: { bold: true }, alignment: { horizontal: 'center', wrapText: true } }));
  (report.organizations || []).flatMap((organization) => {
    const currencies = new Set([...(organization.totalVolumeByCurrency || []).map((row) => row.currency), ...(organization.platformRevenueByCurrency || []).map((row) => row.currency)]);
    return [...currencies].map((currency) => ({ organization, currency,
      volume: organization.totalVolumeByCurrency?.find((row) => row.currency === currency)?.amount ?? 0,
      commission: organization.platformRevenueByCurrency?.find((row) => row.currency === currency)?.amount ?? 'A consultar' }));
  }).forEach(({ organization, currency, volume, commission }, index) => { const row = organizations.addRow([organization.orgName, organization.planName, organization.eventCount, currency, commission, volume, billingLabel(organization.billingStatus), organization.organizationStatus === 'active' ? 'Activa' : organization.organizationStatus, xlsxDate(organization.lastActivity)]); row.height = 22; row.eachCell((cell) => styleCell(cell, { fill: index % 2 ? 'FF0B1A23' : XLSX_COLORS.surface })); row.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' }; if (typeof commission === 'number') row.getCell(5).numFmt = xlsxCurrency(currency); row.getCell(6).numFmt = xlsxCurrency(currency); const billing = row.getCell(7); billing.font = { name: 'Aptos', bold: true, color: { argb: organization.billingStatus === 'current' ? XLSX_COLORS.primary : organization.billingStatus === 'pending' ? XLSX_COLORS.warning : XLSX_COLORS.danger } }; });
  if (organizations.rowCount > orgHeader.number) organizations.autoFilter = { from: `A${orgHeader.number}`, to: `I${organizations.rowCount}` };

  const monthly = workbook.addWorksheet('Mensual'); styleWorkbookSheet(monthly); monthly.columns = [{ width: 20 }, { width: 14 }, { width: 24 }, { width: 24 }]; monthly.mergeCells('A1:D2'); monthly.getCell('A1').value = 'Evolución mensual'; styleCell(monthly.getCell('A1'), { fill: XLSX_COLORS.background, font: { size: 20, bold: true, color: { argb: XLSX_COLORS.primary } } }); monthly.addRow(['Mes', 'Moneda', 'Comisiones confirmadas', 'Volumen vendedor']); monthly.getRow(3).eachCell((cell) => styleCell(cell, { fill: 'FF173447', font: { bold: true }, alignment: { horizontal: 'center' } })); (report.monthly || []).flatMap((item) => (item.currency ? [item] : item.totalsByCurrency || [])).forEach((item, index) => { const month = item.month || report.monthly?.find((candidate) => candidate.currency === item.currency)?.month; const row = monthly.addRow([xlsxMonth(month), item.currency, item.commissions ?? 0, item.volume ?? item.amount ?? 0]); row.eachCell((cell) => styleCell(cell, { fill: index % 2 ? 'FF0B1A23' : XLSX_COLORS.surface })); row.getCell(3).numFmt = xlsxCurrency(item.currency || 'ARS'); row.getCell(4).numFmt = xlsxCurrency(item.currency || 'ARS'); }); if (monthly.rowCount > 3) monthly.autoFilter = { from: 'A3', to: `D${monthly.rowCount}` };

  const attention = workbook.addWorksheet('Atención'); styleWorkbookSheet(attention); attention.columns = [{ width: 18 }, { width: 28 }, { width: 18 }, { width: 19 }, { width: 18 }, { width: 18 }, { width: 18 }]; attention.mergeCells('A1:G2'); attention.getCell('A1').value = 'Atención financiera'; styleCell(attention.getCell('A1'), { fill: XLSX_COLORS.background, font: { size: 20, bold: true, color: { argb: XLSX_COLORS.warning } } }); attention.addRow(['Tipo', 'Organización', 'Plan', 'Monto', 'Moneda', 'Estado', 'Fecha']); attention.getRow(3).eachCell((cell) => styleCell(cell, { fill: 'FF173447', font: { bold: true }, alignment: { horizontal: 'center' } })); (report.alertDetails || []).forEach((item, index) => { const row = attention.addRow([item.type, item.orgName, item.planName, item.amount, item.currency || (item.currencyUnavailable ? 'UNKNOWN' : ''), item.status, xlsxDate(item.effectiveAt)]); row.eachCell((cell) => styleCell(cell, { fill: index % 2 ? 'FF0B1A23' : XLSX_COLORS.surface })); if (item.currency && !item.currencyUnavailable) row.getCell(4).numFmt = xlsxCurrency(item.currency); }); if (attention.rowCount > 3) attention.autoFilter = { from: 'A3', to: `G${attention.rowCount}` };
  return workbook;
};

const exportSuperadminPlatformDashboard = async (req, res, next) => {
  try {
    const report = await buildSuperadminPlatformDashboard(req.query);
    const workbook = buildPlatformReportWorkbook(report);
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="identifikte-reporte-plataforma-${stamp}.xlsx"`);
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    next(err);
  }
};

// GET /api/owner/finance-dashboard — consolidated org-level report
const getOwnerFinanceDashboard = async (req, res, next) => {
  try {
    const report = await getFinanceReport({ organizationId: req.user.organizationId });
    const orgRes = await db.query(
      `SELECT o.currency, (p.limits->>'marketplace_fee_percent')::numeric AS fee_percent
       FROM organizations o 
       LEFT JOIN plans p ON o.active_plan_id = p.id 
       WHERE o.id = $1`,
      [req.user.organizationId]
    );
    report.summary.defaultCurrency = orgRes.rows[0]?.currency || 'ARS';
    report.summary.feePercent = orgRes.rows[0]?.fee_percent == null ? null : Number(orgRes.rows[0].fee_percent);
    res.json({ success: true, data: report });
  } catch (err) {
    if (err instanceof AppError) {
      return next(err);
    }
    next(err);
  }
};

const getFinanceExportStatus = async (req, res, next) => {
  try {
    const { jobId } = req.params;
    const job = await exportJobQueue.getExportJobStatus(db, jobId);

    if (!job) {
      throw new AppError('Job de exportación no encontrado', 404, 'NOT_FOUND');
    }

    // Verify access
    if (job.organization_id && req.user.organizationId !== job.organization_id && req.user.role !== 'superadmin') {
      throw new AppError('No tienes acceso a este job', 403, 'FORBIDDEN');
    }

    res.json({
      success: true,
      data: {
        id: job.id,
        status: job.status,
        fileUrl: job.file_url,
        errorMessage: job.error_message,
        createdAt: job.created_at,
        completedAt: job.completed_at,
      },
    });
  } catch (err) {
    next(err);
  }
};

const exportOwnerFinanceDashboard = async (req, res, next) => {
  try {
    const { page, limit } = normalizeExportQuery(req.query);

    const report = await getFinanceReport({ organizationId: req.user.organizationId });
    const organizationResult = await db.query(
      `SELECT o.name, o.currency,
        (p.limits->>'marketplace_fee_percent')::numeric AS fee_percent
       FROM organizations o
       LEFT JOIN plans p ON p.id = o.active_plan_id
       WHERE o.id = $1`,
      [req.user.organizationId]
    );
    const organization = organizationResult.rows[0] || {};
    report.summary.defaultCurrency = organization.currency || 'ARS';
    report.summary.feePercent = organization.fee_percent == null ? null : toNumber(organization.fee_percent);

    return await sendFinanceExport(res, {
      report,
      format: 'xlsx',
      filenameBase: 'reporte-financiero',
      eventPage: page,
      eventLimit: limit,
      branding: {
        organizationName: organization.name || 'Tu organización',
        currency: report.summary.defaultCurrency,
        logoPath: PLATFORM_LOGO_PATH,
        feePercent: report.summary.feePercent,
      },
    });
  } catch (err) {
    next(err);
  }
};

const exportSuperadminFinanceDashboard = async (req, res, next) => {
  try {
    const { format, page, limit } = normalizeExportQuery(req.query);

    const report = await getFinanceReport({ organizationId: null });

    return await sendFinanceExport(res, {
      report,
      format,
      filenameBase: 'reporte-financiero-global',
      eventPage: page,
      eventLimit: limit,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getEventFinanceDashboard,
  getSuperadminFinanceDashboard,
  exportSuperadminFinanceDashboard,
  getSuperadminPlatformDashboard,
  exportSuperadminPlatformDashboard,
  getOwnerFinanceDashboard,
  exportOwnerFinanceDashboard,
  getFinanceExportStatus,
  getFinanceReport,
};
