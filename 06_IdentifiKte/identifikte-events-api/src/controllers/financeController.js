const XLSX = require('xlsx');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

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

  return {
    scope: eventId ? 'event' : 'superadmin',
    eventId,
    summary: {
      totalIncome: toNumber(summary.total_income),
      pendingCollection: toNumber(summary.pending_collection),
      ticketsSold: Number.parseInt(summary.tickets_sold, 10) || 0,
      ticketsPending: Number.parseInt(summary.tickets_pending, 10) || 0,
      averagePerRegistration: toNumber(summary.average_per_registration),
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
};
