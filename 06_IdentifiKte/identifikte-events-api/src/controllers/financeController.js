const XLSX = require('xlsx');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { getConsumedOptions } = require('../services/registrationCore');
const { normalizeRegistrationFormSchema } = require('../services/registrationFormSchema');

const MAX_EXPORT_ROWS = 100;
const DEFAULT_EXPORT_ROWS = 50;

const monthLabelFormatter = new Intl.DateTimeFormat('es-AR', {
  month: 'short',
  year: 'numeric',
});

const toNumber = (value) => Number.parseFloat(value || 0);

const normalizeMonthLabel = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || '');

  return monthLabelFormatter.format(date).replace('.', '');
};

const buildScopeClause = (eventId, alias = 'e') => {
  if (!eventId) {
    return { clause: '', params: [] };
  }

  return {
    clause: `WHERE ${alias}.id = $1`,
    params: [eventId],
  };
};

const normalizeExportQuery = (query = {}) => ({
  format: query.format === 'xlsx' ? 'xlsx' : 'csv',
  page: Math.max(1, Number(query.page) || 1),
  limit: Math.min(MAX_EXPORT_ROWS, Math.max(1, Number(query.limit) || DEFAULT_EXPORT_ROWS)),
});

const sanitizeFilenamePart = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'report';

const buildFinanceWorkbook = (report, { eventPage = 1, eventLimit = MAX_EXPORT_ROWS } = {}) => {
  const workbook = XLSX.utils.book_new();
  const eventOffset = (eventPage - 1) * eventLimit;
  const eventRows = (report.events || []).slice(eventOffset, eventOffset + eventLimit);

  const summaryRows = [
    { metric: 'ingresos_totales', value: toNumber(report.summary.totalIncome) },
    { metric: 'pendientes_de_cobro', value: toNumber(report.summary.pendingCollection) },
    { metric: 'tickets_vendidos', value: Number.parseInt(report.summary.ticketsSold, 10) || 0 },
    { metric: 'tickets_pendientes', value: Number.parseInt(report.summary.ticketsPending, 10) || 0 },
    { metric: 'promedio_por_inscripcion', value: toNumber(report.summary.averagePerRegistration) },
  ];

  const monthlyRows = (report.monthly || []).map((row) => ({
    mes: row.label || normalizeMonthLabel(row.month),
    ingresos: toNumber(row.income),
    pendientes_de_cobro: toNumber(row.pendingCollection),
    tickets_vendidos: Number.parseInt(row.ticketsSold, 10) || 0,
    tickets_pendientes: Number.parseInt(row.ticketsPending, 10) || 0,
  }));

  const eventSheetRows = eventRows.map((row) => ({
    evento: row.eventName,
    slug: row.eventSlug,
    estado: row.eventStatus,
    ingresos: toNumber(row.income),
    pendientes_de_cobro: toNumber(row.pendingCollection),
    tickets_vendidos: Number.parseInt(row.ticketsSold, 10) || 0,
    tickets_pendientes: Number.parseInt(row.ticketsPending, 10) || 0,
    promedio_por_inscripcion: toNumber(row.averagePerRegistration),
  }));

  const categoryRows = (report.ticketCategories || []).map((row) => ({
    categoria: row.ticketCategory,
    ingresos: toNumber(row.income),
    tickets_vendidos: Number.parseInt(row.ticketsSold, 10) || 0,
    tickets_pendientes: Number.parseInt(row.ticketsPending, 10) || 0,
    promedio: toNumber(row.averagePrice),
  }));

  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(summaryRows), 'resumen');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(monthlyRows), 'mensual');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(eventSheetRows), 'eventos');
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(categoryRows), 'categorias');

  return { workbook, eventRows };
};

const buildFinanceCsv = (report, eventRows = []) => {
  const rows = eventRows.map((row) => ({
    evento: row.eventName,
    slug: row.eventSlug,
    estado: row.eventStatus,
    ingresos: toNumber(row.income),
    pendientes_de_cobro: toNumber(row.pendingCollection),
    tickets_vendidos: Number.parseInt(row.ticketsSold, 10) || 0,
    tickets_pendientes: Number.parseInt(row.ticketsPending, 10) || 0,
    promedio_por_inscripcion: toNumber(row.averagePerRegistration),
  }));

  const sheet = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(sheet, { FS: ',', RS: '\n' });
  return `\ufeff${csv}`;
};

const sendFinanceExport = (res, { report, format, filenameBase, eventPage, eventLimit }) => {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeBase = sanitizeFilenamePart(filenameBase);
  const filename = `${safeBase}-${stamp}.${format === 'xlsx' ? 'xlsx' : 'csv'}`;
  const { workbook, eventRows } = buildFinanceWorkbook(report, { eventPage, eventLimit });

  if (format === 'xlsx') {
    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(buffer);
  }

  const csv = buildFinanceCsv(report, eventRows);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.send(csv);
};

const getFinanceReport = async ({ eventId = null } = {}) => {
  const scope = buildScopeClause(eventId, 'e');
  const summaryScope = buildScopeClause(eventId, 'e');
  const registrationScope = buildScopeClause(eventId, 'r');
  const monthlyWhere = eventId
    ? "WHERE e.id = $1 AND r.payment_status IN ('paid', 'pending')"
    : "WHERE r.payment_status IN ('paid', 'pending')";

  const summaryResult = await db.query(
    `
      SELECT
        COALESCE(SUM(r.ticket_price) FILTER (WHERE r.payment_status = 'paid'), 0) AS total_income,
        COALESCE(SUM(r.ticket_price) FILTER (WHERE r.payment_status = 'pending'), 0) AS pending_collection,
        COUNT(*) FILTER (WHERE r.payment_status = 'paid' AND r.ticket_price > 0) AS tickets_sold,
        COUNT(*) FILTER (WHERE r.payment_status = 'pending' AND r.ticket_price > 0) AS tickets_pending,
        COALESCE(AVG(r.ticket_price) FILTER (WHERE r.payment_status = 'paid' AND r.ticket_price IS NOT NULL), 0) AS average_per_registration
      FROM registrations r
      INNER JOIN events e ON e.id = r.event_id
      ${summaryScope.clause}
    `,
    summaryScope.params
  );

  const monthlyResult = await db.query(
    `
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
          COALESCE(SUM(r.ticket_price) FILTER (WHERE r.payment_status = 'paid'), 0) AS income,
          COALESCE(SUM(r.ticket_price) FILTER (WHERE r.payment_status = 'pending'), 0) AS pending_collection,
          COUNT(*) FILTER (WHERE r.payment_status = 'paid' AND r.ticket_price > 0) AS tickets_sold,
          COUNT(*) FILTER (WHERE r.payment_status = 'pending') AS tickets_pending
        FROM registrations r
        INNER JOIN events e ON e.id = r.event_id
        ${monthlyWhere}
        GROUP BY 1
      )
      SELECT
        m.month_start,
        COALESCE(d.income, 0) AS income,
        COALESCE(d.pending_collection, 0) AS pending_collection,
        COALESCE(d.tickets_sold, 0) AS tickets_sold,
        COALESCE(d.tickets_pending, 0) AS tickets_pending
      FROM months m
      LEFT JOIN monthly_data d ON d.month_start = m.month_start
      ORDER BY m.month_start
    `,
    registrationScope.params
  );

  const eventsResult = await db.query(
    `
      SELECT
        e.id AS event_id,
        e.name AS event_name,
        e.slug AS event_slug,
        e.status AS event_status,
        COALESCE(SUM(r.ticket_price) FILTER (WHERE r.payment_status = 'paid'), 0) AS income,
        COALESCE(SUM(r.ticket_price) FILTER (WHERE r.payment_status = 'pending'), 0) AS pending_collection,
        COUNT(*) FILTER (WHERE r.payment_status = 'paid' AND r.ticket_price > 0) AS tickets_sold,
        COUNT(*) FILTER (WHERE r.payment_status = 'pending' AND r.ticket_price > 0) AS tickets_pending,
        COALESCE(AVG(r.ticket_price) FILTER (WHERE r.payment_status = 'paid' AND r.ticket_price IS NOT NULL), 0) AS average_per_registration
      FROM events e
      LEFT JOIN registrations r ON r.event_id = e.id
      ${scope.clause}
      GROUP BY e.id, e.name, e.slug, e.status
      ORDER BY income DESC, e.name ASC
    `,
    scope.params
  );

  const categoriesResult = await db.query(
    `
      SELECT
        COALESCE(NULLIF(BTRIM(r.ticket_type), ''), 'Sin categoria') AS ticket_category,
        COALESCE(SUM(r.ticket_price) FILTER (WHERE r.payment_status = 'paid'), 0) AS income,
        COUNT(*) FILTER (WHERE r.payment_status = 'paid' AND r.ticket_price > 0) AS tickets_sold,
        COUNT(*) FILTER (WHERE r.payment_status = 'pending' AND r.ticket_price > 0) AS tickets_pending,
        COALESCE(AVG(r.ticket_price) FILTER (WHERE r.payment_status = 'paid' AND r.ticket_price IS NOT NULL), 0) AS average_price
      FROM registrations r
      INNER JOIN events e ON e.id = r.event_id
      ${registrationScope.clause}
      GROUP BY 1
      ORDER BY income DESC, ticket_category ASC
    `,
    registrationScope.params
  );

  const summary = summaryResult.rows[0] || {};
  const events = eventsResult.rows.map((row) => ({
    eventId: row.event_id,
    eventName: row.event_name,
    eventSlug: row.event_slug,
    eventStatus: row.event_status,
    income: toNumber(row.income),
    pendingCollection: toNumber(row.pending_collection),
    ticketsSold: Number.parseInt(row.tickets_sold, 10) || 0,
    ticketsPending: Number.parseInt(row.tickets_pending, 10) || 0,
    averagePerRegistration: toNumber(row.average_per_registration),
  }));

  const monthly = monthlyResult.rows.map((row) => ({
    month: row.month_start,
    label: normalizeMonthLabel(row.month_start),
    income: toNumber(row.income),
    pendingCollection: toNumber(row.pending_collection),
    ticketsSold: Number.parseInt(row.tickets_sold, 10) || 0,
    ticketsPending: Number.parseInt(row.tickets_pending, 10) || 0,
  }));

  const ticketCategories = categoriesResult.rows.map((row) => ({
    ticketCategory: row.ticket_category,
    income: toNumber(row.income),
    ticketsSold: Number.parseInt(row.tickets_sold, 10) || 0,
    ticketsPending: Number.parseInt(row.tickets_pending, 10) || 0,
    averagePrice: toNumber(row.average_price),
  }));

  const topEvent = events[0] || null;

  // Calculate projected revenue and add-ons metrics
  const projectedResult = await db.query(
    `
      SELECT
        e.id AS event_id,
        e.registration_form_schema,
        COALESCE((e.settings->>'capacity')::int, 0) AS capacity,
        COALESCE((e.settings->>'price')::numeric, 0) AS price
      FROM events e
      ${scope.clause}
    `,
    scope.params
  );

  const projectedMap = {};
  let totalProjectedRevenue = 0;
  
  // Add-ons data
  let addonsIncome = 0;
  let addonsProjected = 0;
  let addonDetails = [];

  for (const row of projectedResult.rows) {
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
    scope: eventId ? 'event' : 'superadmin',
    eventId,
    summary: {
      totalIncome: toNumber(summary.total_income),
      pendingCollection: toNumber(summary.pending_collection),
      ticketsSold: Number.parseInt(summary.tickets_sold, 10) || 0,
      ticketsPending: Number.parseInt(summary.tickets_pending, 10) || 0,
      averagePerRegistration: toNumber(summary.average_per_registration),
      projectedRevenue: totalProjectedRevenue,
    },
    addons: {
      income: addonsIncome,
      projected: addonsProjected,
      details: addonDetails
    },
    topEvent,
    monthly,
    events,
    ticketCategories,
  };
};

const getEventFinanceDashboard = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const report = await getFinanceReport({ eventId });
    
    // Inject currency from organization
    const orgRes = await db.query(
      `SELECT o.currency, COALESCE((p.limits->>'marketplace_fee_percent')::numeric, 8) AS fee_percent 
       FROM organizations o 
       JOIN events e ON e.organization_id = o.id 
       LEFT JOIN plans p ON o.active_plan_id = p.id 
       WHERE e.id = $1`,
      [eventId]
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
        COALESCE(SUM(
          r.ticket_price * COALESCE((p.limits->>'marketplace_fee_percent')::numeric, 8) / 100
        ) FILTER (WHERE r.payment_status = 'paid'), 0) AS commissions_collected,
        COALESCE(SUM(
          r.ticket_price * COALESCE((p.limits->>'marketplace_fee_percent')::numeric, 8) / 100
        ) FILTER (WHERE r.payment_status = 'pending'), 0) AS commissions_pending,
        COALESCE(SUM(r.ticket_price) FILTER (WHERE r.payment_status = 'paid'), 0) AS total_volume_paid,
        COALESCE(SUM(r.ticket_price) FILTER (WHERE r.payment_status = 'pending'), 0) AS total_volume_pending,
        COUNT(*) FILTER (WHERE r.payment_status = 'paid' AND r.ticket_price > 0) AS total_tickets_sold,
        COUNT(*) FILTER (WHERE r.payment_status = 'pending' AND r.ticket_price > 0) AS total_tickets_pending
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
        (SELECT COUNT(*) FROM organizations) AS total_organizations,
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
          COALESCE(SUM(
            r.ticket_price * COALESCE((p.limits->>'marketplace_fee_percent')::numeric, 8) / 100
          ) FILTER (WHERE r.payment_status = 'paid'), 0) AS commissions,
          COALESCE(SUM(
            r.ticket_price * COALESCE((p.limits->>'marketplace_fee_percent')::numeric, 8) / 100
          ) FILTER (WHERE r.payment_status = 'pending'), 0) AS commissions_pending,
          COALESCE(SUM(r.ticket_price) FILTER (WHERE r.payment_status = 'paid'), 0) AS volume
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
        COALESCE(SUM(r.ticket_price) FILTER (WHERE r.payment_status = 'paid'), 0) AS total_volume,
        COALESCE(SUM(
          r.ticket_price * COALESCE((p.limits->>'marketplace_fee_percent')::numeric, 8) / 100
        ) FILTER (WHERE r.payment_status = 'paid'), 0) AS platform_revenue
      FROM organizations o
      LEFT JOIN plans p ON o.active_plan_id = p.id
      LEFT JOIN events e ON e.organization_id = o.id
      LEFT JOIN registrations r ON r.event_id = e.id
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
    const organizationId = req.user.organizationId;
    if (!organizationId) {
      throw new AppError('No se encontró la organización asociada a tu cuenta', 400);
    }

    const orgRes = await db.query(`SELECT o.currency,
          COALESCE((p.limits->>'marketplace_fee_percent')::numeric, 8) AS fee_percent FROM organizations o LEFT JOIN plans p ON o.active_plan_id = p.id WHERE o.id = $1`, [organizationId]);
    const currency = orgRes.rows[0]?.currency || 'ARS';
    const feePercent = orgRes.rows[0]?.fee_percent || 8;

    // Get all events for this org
    const eventsResult = await db.query(`
      SELECT
        e.id AS event_id,
        e.name AS event_name,
        e.status AS event_status,
        COALESCE((e.settings->>'capacity')::int, 0) AS capacity,
        COALESCE((e.settings->>'price')::numeric, 0) AS price,
        COALESCE(SUM(r.ticket_price) FILTER (WHERE r.payment_status = 'paid'), 0) AS income,
        COALESCE(SUM(r.ticket_price) FILTER (WHERE r.payment_status = 'pending'), 0) AS pending,
        COUNT(*) FILTER (WHERE r.payment_status = 'paid' AND r.ticket_price > 0) AS tickets_sold,
        COUNT(*) FILTER (WHERE r.payment_status = 'pending' AND r.ticket_price > 0) AS tickets_pending,
        COUNT(*) AS total_registrations
      FROM events e
      LEFT JOIN registrations r ON r.event_id = e.id
      WHERE e.organization_id = $1
      GROUP BY e.id, e.name, e.status, e.settings
      ORDER BY income DESC
    `, [organizationId]);

    let totalIncome = 0;
    let totalPending = 0;
    let totalProjected = 0;
    let totalTicketsSold = 0;
    let totalTicketsPending = 0;
    let totalRegistrations = 0;

    const events = eventsResult.rows.map(row => {
      const projected = toNumber(row.capacity) * toNumber(row.price);
      const income = toNumber(row.income);
      const pending = toNumber(row.pending);
      const sold = parseInt(row.tickets_sold, 10) || 0;
      const pendingTickets = parseInt(row.tickets_pending, 10) || 0;
      const regs = parseInt(row.total_registrations, 10) || 0;

      totalIncome += income;
      totalPending += pending;
      totalProjected += projected;
      totalTicketsSold += sold;
      totalTicketsPending += pendingTickets;
      totalRegistrations += regs;

      return {
        eventId: row.event_id,
        eventName: row.event_name,
        eventStatus: row.event_status,
        capacity: parseInt(row.capacity, 10) || 0,
        price: toNumber(row.price),
        income,
        pending,
        projectedRevenue: projected,
        ticketsSold: sold,
        ticketsPending: pendingTickets,
        totalRegistrations: regs,
        occupancyPercent: parseInt(row.capacity, 10) > 0
          ? Math.round((regs / parseInt(row.capacity, 10)) * 100)
          : 0,
      };
    });

    res.json({
      success: true,
      data: {
        summary: {
          currency,
          feePercent,
          totalIncome,
          pendingCollection: totalPending,
          projectedRevenue: totalProjected,
          ticketsSold: totalTicketsSold,
          ticketsPending: totalTicketsPending,
          totalRegistrations,
          revenueVsProjected: totalProjected > 0
            ? Math.round((totalIncome / totalProjected) * 100)
            : 0,
          averagePerRegistration: totalTicketsSold > 0 ? (totalIncome / totalTicketsSold) : 0,
        },
        events,
        topEvent: events[0] || null,
        monthly: [], // Optional: add monthly chart support later for owner if needed
      },
    });
  } catch (err) {
    next(err);
  }
};

const exportSuperadminFinanceDashboard = async (req, res, next) => {
  try {
    const report = await getFinanceReport();
    const { format, page, limit } = normalizeExportQuery(req.query);

    return sendFinanceExport(res, {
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

module.exports = {
  getEventFinanceDashboard,
  getSuperadminFinanceDashboard,
  exportSuperadminFinanceDashboard,
  getSuperadminPlatformDashboard,
  getOwnerFinanceDashboard,
};
