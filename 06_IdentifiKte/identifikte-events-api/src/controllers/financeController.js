const db = require('../config/database');
const financeRepository = require('../repositories/FinanceRepository');
const exportJobQueue = require('../services/exportJobQueue');
const { AppError } = require('../middleware/errorHandler');
const { getConsumedOptions } = require('../services/registrationCore');
const { normalizeRegistrationFormSchema, calculateRegistrationTotal } = require('../services/registrationFormSchema');
const { resolveEventBillingContext } = require('../services/billing/planResolutionService');
const {
  paidRegistration,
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

  const summary = summaryResultRows || {};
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
    if (month) addonsByMonth.set(month, toNumber(addonsByMonth.get(month)) + amount);
    if (day) addonsByDay.set(day, toNumber(addonsByDay.get(day)) + amount);
  }
  const events = eventsResultRows.map((row) => ({
    eventId: row.event_id,
    eventName: row.event_name,
    eventSlug: row.event_slug,
    eventStatus: row.event_status,
    eventDate: row.event_date,
    income: toNumber(row.income),
    pendingCollection: toNumber(row.pending_collection),
    ticketsSold: Number.parseInt(row.tickets_sold, 10) || 0,
    ticketsPaid: Number.parseInt(row.tickets_paid, 10) || 0,
    providerTicketsSold: Number.parseInt(row.provider_tickets_sold, 10) || 0,
    manualTicketsSold: Number.parseInt(row.manual_tickets_sold, 10) || 0,
    bankTransferTicketsSold: Number.parseInt(row.bank_transfer_tickets_sold, 10) || 0,
    complimentaryTickets: Number.parseInt(row.complimentary_tickets, 10) || 0,
      ticketsPending: Number.parseInt(row.tickets_pending, 10) || 0,
    ticketsRefunded: Number.parseInt(row.tickets_refunded, 10) || 0,
    checkIns: Number.parseInt(row.check_ins, 10) || 0,
    averagePerRegistration: toNumber(row.average_per_registration),
  }));

  const monthly = monthlyResultRows.map((row) => ({
    month: row.month_start,
    label: normalizeMonthLabel(row.month_start),
    income: toNumber(row.income),
    pendingCollection: toNumber(row.pending_collection),
    netMovement: toNumber(row.net_movement),
    refundedAmount: toNumber(row.refunded_amount),
    addonsIncome: toNumber(addonsByMonth.get(periodKey(row.month_start, 'month'))),
    ledgerEntryCount: Number.parseInt(row.ledger_entry_count, 10) || 0,
    openingBalance: toNumber(row.opening_balance),
    ticketsSold: Number.parseInt(row.tickets_sold, 10) || 0,
    providerTicketsSold: Number.parseInt(row.provider_tickets_sold, 10) || 0,
    manualTicketsSold: Number.parseInt(row.manual_tickets_sold, 10) || 0,
    complimentaryTickets: Number.parseInt(row.complimentary_tickets, 10) || 0,
    ticketsPending: Number.parseInt(row.tickets_pending, 10) || 0,
  }));

  const daily = dailyResultRows.map((row) => ({
    day: row.day_start,
    income: toNumber(row.income),
    netMovement: toNumber(row.net_movement),
    refundedAmount: toNumber(row.refunded_amount),
    addonsIncome: toNumber(addonsByDay.get(periodKey(row.day_start, 'day'))),
    ledgerEntryCount: Number.parseInt(row.ledger_entry_count, 10) || 0,
    openingBalance: toNumber(row.opening_balance),
  }));

  const ticketCategories = categoriesResultRows.map((row) => ({
    ticketCategory: row.ticket_category,
    income: toNumber(row.income),
    ticketsSold: Number.parseInt(row.tickets_sold, 10) || 0,
    providerTicketsSold: Number.parseInt(row.provider_tickets_sold, 10) || 0,
    manualTicketsSold: Number.parseInt(row.manual_tickets_sold, 10) || 0,
    complimentaryTickets: Number.parseInt(row.complimentary_tickets, 10) || 0,
    ticketsPending: Number.parseInt(row.tickets_pending, 10) || 0,
    averagePrice: toNumber(row.average_price),
  }));

  const topEvent = events[0] || null;

  // Calculate projected revenue and add-ons metrics
  const projectedResultRows = await financeRepository.getProjectedMetrics(eventId, organizationId);

  const projectedMap = {};
  let totalProjectedRevenue = 0;
  
  // Add-ons data
  let addonsIncome = 0;
  let addonsProjected = 0;
  let addonDetails = [];

  for (const row of projectedResultRows) {
    // 1. Base Projection
    const basePrice = toNumber(row.price);
    const projected = toNumber(row.capacity) * basePrice;
    projectedMap[row.event_id] = projected;
    totalProjectedRevenue += projected;
    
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
              
              addonsIncome += income;
              addonsProjected += projectedAddon;
              
              if (limitToUse > 0 || count > 0) {
                addonDetails.push({
                   eventId: row.event_id,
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
           
           addonsIncome += income;
           addonsProjected += projectedAddon;
           
           if (limitToUse > 0 || count > 0) {
             addonDetails.push({
                eventId: row.event_id,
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
    evt.projectedRevenue = projectedMap[evt.eventId] || 0;
  }

  return {
    scope: eventId ? 'event' : (organizationId ? 'organization' : 'superadmin'),
    eventId,
    summary: {
      totalIncome: toNumber(summary.total_income),
      pendingCollection: toNumber(summary.pending_collection),
    ticketsSold: Number.parseInt(summary.tickets_sold, 10) || 0,
      ticketsPaid: Number.parseInt(summary.tickets_paid, 10) || 0,
      providerTicketsSold: Number.parseInt(summary.provider_tickets_sold, 10) || 0,
      manualTicketsSold: Number.parseInt(summary.manual_tickets_sold, 10) || 0,
      bankTransferTicketsSold: Number.parseInt(summary.bank_transfer_tickets_sold, 10) || 0,
      complimentaryTickets: Number.parseInt(summary.complimentary_tickets, 10) || 0,
      ticketsPending: Number.parseInt(summary.tickets_pending, 10) || 0,
      ticketsRefunded: Number.parseInt(summary.tickets_refunded, 10) || 0,
      checkIns: Number.parseInt(summary.check_ins, 10) || 0,
      averagePerRegistration: toNumber(summary.average_per_registration),
      attendanceRate: Number.parseInt(summary.tickets_paid, 10) > 0
        ? (Number.parseInt(summary.check_ins, 10) || 0) / Number.parseInt(summary.tickets_paid, 10)
        : null,
      projectedRevenue: totalProjectedRevenue,
    },
    addons: {
      income: addonsIncome,
      projected: addonsProjected,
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
    report.summary.currency = orgRes.rows[0]?.currency || 'ARS';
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

// GET /api/superadmin/platform-dashboard
const getSuperadminPlatformDashboard = async (req, res, next) => {
  try {
    const periodMonths = Number(req.query.period || 12);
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
    if (req.query.organizationId) {
      params.push(req.query.organizationId);
      organizationConditions.push(`o.id = $${params.length}`);
    }
    if (req.query.search) {
      params.push(`%${req.query.search}%`);
      organizationConditions.push(`o.name ILIKE $${params.length}`);
    }
    const organizationWhere = organizationConditions.join(' AND ');

    const [mrrResult, financeResult, countsResult, monthlyResult, planResult, alertsResult, organizationsResult, alertDetailsResult] = await Promise.all([
      db.query(`
        SELECT
          COALESCE(SUM(p.price) FILTER (WHERE s.status = 'active'), 0) AS current_mrr
        FROM organizations o
        LEFT JOIN subscriptions s ON s.organization_id = o.id
        LEFT JOIN plans p ON p.id = s.plan_id
        WHERE ${organizationWhere}
      `, params),
      db.query(`
        SELECT
          COALESCE(SUM(${identifiKteRevenue('r')}) FILTER (
            WHERE ${paidRegistration('r')} AND COALESCE(r.paid_at, r.created_at) >= $1 AND COALESCE(r.paid_at, r.created_at) < $2
          ), 0) AS commissions_collected,
          COALESCE(SUM(${identifiKteRevenue('r')}) FILTER (
            WHERE ${paidRegistration('r')} AND COALESCE(r.paid_at, r.created_at) >= $3 AND COALESCE(r.paid_at, r.created_at) < $1
          ), 0) AS previous_commissions_collected,
          COALESCE(SUM(${identifiKteRevenue('r')}) FILTER (
            WHERE r.payment_status = 'pending' AND r.created_at >= $1 AND r.created_at < $2
          ), 0) AS commissions_pending,
          COALESCE(SUM(${identifiKteRevenue('r')}) FILTER (
            WHERE r.payment_status = 'pending' AND r.created_at >= $3 AND r.created_at < $1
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
            WHERE r.payment_status = 'pending' AND ${buyerTotal('r')} > 0 AND r.created_at >= $1 AND r.created_at < $2
          ) AS tickets_pending
        FROM registrations r
        INNER JOIN events e ON e.id = r.event_id
        INNER JOIN organizations o ON o.id = e.organization_id
        LEFT JOIN plans p ON p.id = o.active_plan_id
        WHERE ${organizationWhere}
      `, params),
      db.query(`
        SELECT
          COUNT(DISTINCT o.id) FILTER (WHERE COALESCE(o.status, 'active') = 'active') AS active_organizations,
          COUNT(DISTINCT e.id) FILTER (WHERE e.status = 'active') AS active_events,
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
            COALESCE(SUM(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS volume,
            COALESCE(SUM(${identifiKteRevenue('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS commissions
          FROM registrations r
          INNER JOIN events e ON e.id = r.event_id
          INNER JOIN organizations o ON o.id = e.organization_id
          LEFT JOIN plans p ON p.id = o.active_plan_id
          WHERE ${organizationWhere}
            AND COALESCE(r.paid_at, r.created_at) >= $1
            AND COALESCE(r.paid_at, r.created_at) < $2
          GROUP BY 1
        )
        SELECT m.month_start, COALESCE(d.volume, 0) AS volume, COALESCE(d.commissions, 0) AS commissions
        FROM months m
        LEFT JOIN monthly_data d ON d.month_start = m.month_start
        ORDER BY m.month_start
      `, params),
      db.query(`
        SELECT p.name AS plan_name,
          COUNT(DISTINCT o.id) AS organizations,
          COALESCE(SUM(p.price), 0) AS mrr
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
            COALESCE(SUM(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS total_volume,
            COALESCE(SUM(${identifiKteRevenue('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS platform_revenue,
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
          WHERE ${organizationWhere}
          GROUP BY o.id, o.name, o.status, o.updated_at, p.name, p.limits
        )
        SELECT * FROM performance
        ${req.query.billingStatus ? `WHERE billing_status = $${params.length + 1}` : ''}
        ORDER BY total_volume DESC, org_name ASC
      `, req.query.billingStatus ? [...params, req.query.billingStatus] : params),
      db.query(`
        SELECT * FROM (
          SELECT
            'overdue'::text AS type,
            i.id,
            o.id AS org_id,
            o.name AS org_name,
            COALESCE(p.name, 'Sin plan') AS plan_name,
            i.amount,
            COALESCE(o.currency, 'USD') AS currency,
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
            'USD'::text AS currency,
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
    ]);

    const mrr = mrrResult.rows[0] || {};
    const finance = financeResult.rows[0] || {};
    const counts = countsResult.rows[0] || {};
    const alerts = alertsResult.rows[0] || {};
    const ticketsSold = parseInt(finance.tickets_sold, 10) || 0;
    const ticketsPending = parseInt(finance.tickets_pending, 10) || 0;

    res.json({
      success: true,
      data: {
        period: { months: periodMonths, start: periodStart, end: periodEnd, comparisonStart: previousStart },
        metrics: {
          mrr: { current: toNumber(mrr.current_mrr), currency: 'USD', source: 'Suscripciones activas · corte actual' },
          commissionsCollected: { current: toNumber(finance.commissions_collected), previous: toNumber(finance.previous_commissions_collected), currency: 'ARS', source: 'Inscripciones cobradas' },
          commissionsReceivable: { current: toNumber(finance.commissions_pending), previous: toNumber(finance.previous_commissions_pending), currency: 'ARS', source: 'Inscripciones pendientes' },
          processedVolume: { current: toNumber(finance.total_volume_paid), previous: toNumber(finance.previous_volume_paid), currency: 'ARS', source: 'Pagos confirmados' },
        },
        platform: {
          activeOrganizations: parseInt(counts.active_organizations, 10) || 0,
          activeEvents: parseInt(counts.active_events, 10) || 0,
          totalEvents: parseInt(counts.total_events, 10) || 0,
          ticketsSold,
          ticketsPending,
          paymentRate: ticketsSold + ticketsPending > 0 ? (ticketsSold / (ticketsSold + ticketsPending)) * 100 : 0,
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
          currency: row.currency || 'USD',
          effectiveAt: row.effective_at,
          status: row.status,
        })),
        monthly: monthlyResult.rows.map(row => ({
          month: row.month_start,
          label: normalizeMonthLabel(row.month_start),
          commissions: toNumber(row.commissions),
          volume: toNumber(row.volume),
        })),
        planDistribution: planResult.rows.map(row => ({
          planName: row.plan_name,
          organizations: parseInt(row.organizations, 10) || 0,
          mrr: toNumber(row.mrr),
        })),
        organizations: organizationsResult.rows.map(row => ({
          orgId: row.org_id,
          orgName: row.org_name,
          planName: row.plan_name,
          feePercent: toNumber(row.fee_percent),
          eventCount: parseInt(row.event_count, 10) || 0,
          totalVolume: toNumber(row.total_volume),
          platformRevenue: toNumber(row.platform_revenue),
          billingStatus: row.billing_status,
          organizationStatus: row.org_status,
          lastActivity: row.last_activity,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/owner/finance-dashboard — consolidated org-level report
const getOwnerFinanceDashboard = async (req, res, next) => {
  try {
    const report = await getFinanceReport({ organizationId: req.user.organizationId });
    const orgRes = await db.query(
      `SELECT o.currency, COALESCE((p.limits->>'marketplace_fee_percent')::numeric, 8) AS fee_percent 
       FROM organizations o 
       LEFT JOIN plans p ON o.active_plan_id = p.id 
       WHERE o.id = $1`,
      [req.user.organizationId]
    );
    report.summary.currency = orgRes.rows[0]?.currency || 'ARS';
    report.summary.feePercent = orgRes.rows[0]?.fee_percent || 8;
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
    const { format, page, limit } = normalizeExportQuery(req.query);

    const report = await getFinanceReport({ organizationId: req.user.organizationId });

    return await sendFinanceExport(res, {
      report,
      format,
      filenameBase: 'reporte-financiero',
      eventPage: page,
      eventLimit: limit,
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
  getOwnerFinanceDashboard,
  exportOwnerFinanceDashboard,
  getFinanceExportStatus,
  getFinanceReport,
};
