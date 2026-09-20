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
    // 1. MRR from active subscriptions
    const mrrResult = await db.query(`
      SELECT COALESCE(SUM(p.price), 0) AS mrr
      FROM subscriptions s
      INNER JOIN plans p ON s.plan_id = p.id
      WHERE s.status = 'active'
    `);

    // 2. Commission revenue (marketplace fee) across ALL organizations
    const commissionResult = await db.query(`
      SELECT
        COALESCE(SUM(${identifiKteRevenue('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS commissions_collected,
        COALESCE(SUM(${identifiKteRevenue('r')}) FILTER (WHERE r.payment_status = 'pending'), 0) AS commissions_pending,
        COALESCE(SUM(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS total_volume_paid,
        COALESCE(SUM(${buyerTotal('r')}) FILTER (WHERE r.payment_status = 'pending'), 0) AS total_volume_pending,
        COUNT(*) FILTER (WHERE ${soldTicket('r')}) AS total_tickets_sold,
        COUNT(*) FILTER (WHERE r.payment_status = 'pending' AND ${buyerTotal('r')} > 0) AS total_tickets_pending
      FROM registrations r
      INNER JOIN events e ON e.id = r.event_id
      LEFT JOIN organizations o ON e.organization_id = o.id
      LEFT JOIN plans p ON o.active_plan_id = p.id
    `);

    // 2.5 Projected Commission from all active events
    const projectedCommissionResult = await db.query(`
      SELECT
        COALESCE(SUM(
          COALESCE((e.settings->>'capacity')::numeric, 0) * 
          COALESCE((e.settings->>'price')::numeric, 0) * 
          COALESCE((p.limits->>'marketplace_fee_percent')::numeric, 8) / 100
        ), 0) AS projected_commission
      FROM events e
      LEFT JOIN organizations o ON e.organization_id = o.id
      LEFT JOIN plans p ON o.active_plan_id = p.id
      WHERE e.status = 'active'
    `);

    // 3. Platform counts
    const countsResult = await db.query(`
      SELECT
        (SELECT COUNT(*) FROM organizations WHERE deleted_at IS NULL AND name != 'Default Organization') AS total_organizations,
        (SELECT COUNT(*) FROM events WHERE status = 'active') AS total_active_events,
        (SELECT COUNT(*) FROM events) AS total_events
    `);

    // 4. Monthly commissions (last 12 months)
    const monthlyResult = await db.query(`
      WITH months AS (
        SELECT generate_series(
          date_trunc('month', NOW()) - INTERVAL '11 months',
          date_trunc('month', NOW()),
          INTERVAL '1 month'
        ) AS month_start
      ),
      monthly_data AS (
        SELECT
          date_trunc('month', COALESCE(r.paid_at, r.created_at)) AS month_start,
          COALESCE(SUM(${identifiKteRevenue('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS commissions,
          COALESCE(SUM(${identifiKteRevenue('r')}) FILTER (WHERE r.payment_status = 'pending'), 0) AS commissions_pending,
          COALESCE(SUM(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS volume
        FROM registrations r
        INNER JOIN events e ON e.id = r.event_id
        LEFT JOIN organizations o ON e.organization_id = o.id
        LEFT JOIN plans p ON o.active_plan_id = p.id
        WHERE r.payment_status IN ('paid', 'pending')
        GROUP BY 1
      )
      SELECT
        m.month_start,
        COALESCE(d.commissions, 0) AS commissions,
        COALESCE(d.commissions_pending, 0) AS commissions_pending,
        COALESCE(d.volume, 0) AS volume
      FROM months m
      LEFT JOIN monthly_data d ON d.month_start = m.month_start
      ORDER BY m.month_start
    `);

    // 5. Organization ranking by revenue generated for platform
    const orgRankingResult = await db.query(`
      SELECT
        o.id AS org_id,
        o.name AS org_name,
        COALESCE(p.name, 'Sin plan') AS plan_name,
        COALESCE((p.limits->>'marketplace_fee_percent')::numeric, 8) AS fee_percent,
        COUNT(DISTINCT e.id) AS event_count,
        COALESCE(SUM(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS total_volume,
        COALESCE(SUM(${identifiKteRevenue('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS platform_revenue
      FROM organizations o
      LEFT JOIN plans p ON o.active_plan_id = p.id
      LEFT JOIN events e ON e.organization_id = o.id
      LEFT JOIN registrations r ON r.event_id = e.id
      WHERE o.deleted_at IS NULL AND o.name != 'Default Organization'
      GROUP BY o.id, o.name, p.name, p.limits
      ORDER BY platform_revenue DESC
    `);

    const commission = commissionResult.rows[0] || {};
    const counts = countsResult.rows[0] || {};

    res.json({
      success: true,
      data: {
        mrr: toNumber(mrrResult.rows[0]?.mrr),
        commissions: {
          collected: toNumber(commission.commissions_collected),
          pending: toNumber(commission.commissions_pending),
          projected: toNumber(projectedCommissionResult.rows[0]?.projected_commission),
          totalVolumePaid: toNumber(commission.total_volume_paid),
          totalVolumePending: toNumber(commission.total_volume_pending),
          totalTicketsSold: parseInt(commission.total_tickets_sold, 10) || 0,
          totalTicketsPending: parseInt(commission.total_tickets_pending, 10) || 0,
        },
        counts: {
          organizations: parseInt(counts.total_organizations, 10) || 0,
          activeEvents: parseInt(counts.total_active_events, 10) || 0,
          totalEvents: parseInt(counts.total_events, 10) || 0,
        },
        monthly: monthlyResult.rows.map(row => ({
          month: row.month_start,
          label: normalizeMonthLabel(row.month_start),
          commissions: toNumber(row.commissions),
          commissionsPending: toNumber(row.commissions_pending),
          volume: toNumber(row.volume),
        })),
        organizationRanking: orgRankingResult.rows.map(row => ({
          orgId: row.org_id,
          orgName: row.org_name,
          planName: row.plan_name,
          feePercent: toNumber(row.fee_percent),
          eventCount: parseInt(row.event_count, 10) || 0,
          totalVolume: toNumber(row.total_volume),
          platformRevenue: toNumber(row.platform_revenue),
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
