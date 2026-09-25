const db = require('../config/database');
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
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
const PLATFORM_LOGO_PATH = path.join(__dirname, '../assets/identifikte-logo-fondo-oscuro.png');
const XLSX_COLORS = { background: 'FF07131A', surface: 'FF10232F', border: 'FF29404C', primary: 'FF29E0B4', secondary: 'FF8B6DFF', text: 'FFF4F8FA', muted: 'FF9CB0BA', warning: 'FFE8B74A', danger: 'FFFF7070' };
const xlsxCurrency = (currency) => currency === 'USD' ? 'US$ #,##0' : 'AR$ #,##0';
const xlsxDate = (value) => value ? new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value)) : 'Sin actividad';
const xlsxMonth = (value) => new Intl.DateTimeFormat('es-AR', { month: 'short', year: 'numeric' }).format(new Date(value)).replace('.', '');

const crc32 = (buffer) => {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
};
const pngChunk = (type, data) => {
  const typeBuffer = Buffer.from(type);
  const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4); checksum.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, checksum]);
};
const platformTrendPng = (rows) => {
  const width = 1160; const height = 300; const pixels = Buffer.alloc(width * height * 4);
  const put = (x, y, color) => { if (x < 0 || y < 0 || x >= width || y >= height) return; const at = (y * width + x) * 4; pixels[at] = color[0]; pixels[at + 1] = color[1]; pixels[at + 2] = color[2]; pixels[at + 3] = color[3]; };
  const line = (x0, y0, x1, y1, color) => { let dx = Math.abs(x1 - x0); let sx = x0 < x1 ? 1 : -1; let dy = -Math.abs(y1 - y0); let sy = y0 < y1 ? 1 : -1; let err = dx + dy; while (true) { for (let ox = -1; ox <= 1; ox += 1) for (let oy = -1; oy <= 1; oy += 1) put(x0 + ox, y0 + oy, color); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } } };
  const left = 52; const right = width - 24; const top = 18; const bottom = height - 36;
  for (let row = 0; row < 5; row += 1) { const y = Math.round(top + ((bottom - top) * row / 4)); for (let x = left; x <= right; x += 1) put(x, y, [44, 66, 77, 185]); }
  const max = Math.max(1, ...rows.flatMap((row) => [Number(row.volume || 0), Number(row.commissions || 0)]));
  const point = (row, index, key) => [Math.round(left + ((right - left) * index / Math.max(1, rows.length - 1))), Math.round(bottom - ((Number(row[key] || 0) / max) * (bottom - top)))];
  [['volume', [41, 224, 180, 255]], ['commissions', [139, 109, 255, 255]]].forEach(([key, color]) => rows.forEach((row, index) => { const [x, y] = point(row, index, key); if (index) { const previous = point(rows[index - 1], index - 1, key); line(previous[0], previous[1], x, y, color); } for (let ox = -3; ox <= 3; ox += 1) for (let oy = -3; oy <= 3; oy += 1) if (ox * ox + oy * oy <= 9) put(x + ox, y + oy, color); }));
  const scanlines = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) { const target = y * (width * 4 + 1); scanlines[target] = 0; pixels.copy(scanlines, target + 1, y * width * 4, (y + 1) * width * 4); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', Buffer.from([0, 0, 4, 136, 0, 0, 1, 44, 8, 6, 0, 0, 0])), pngChunk('IDAT', zlib.deflateSync(scanlines)), pngChunk('IEND', Buffer.alloc(0))]);
};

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

    const [mrrResult, financeResult, countsResult, monthlyResult, planResult, alertsResult, organizationsResult, alertDetailsResult] = await Promise.all([
      db.query(`
        SELECT
          COALESCE(SUM(p.price) FILTER (WHERE s.status = 'active'), 0) AS current_mrr,
          COALESCE(SUM(p.price) FILTER (
            WHERE s.created_at < $1
              AND s.current_period_start <= $1
              AND s.current_period_end >= $1
          ), 0) AS previous_mrr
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
        WHERE ${organizationWhere}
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
          COALESCE(SUM(p.price) FILTER (WHERE o.id IS NOT NULL), 0) AS mrr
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
    const previousTicketsSold = parseInt(finance.previous_tickets_sold, 10) || 0;
    const previousTicketsPending = parseInt(finance.previous_tickets_pending, 10) || 0;

    return {
        period: { months: periodMonths, start: periodStart, end: periodEnd, comparisonStart: previousStart },
        metrics: {
          mrr: { current: toNumber(mrr.current_mrr), previous: toNumber(mrr.previous_mrr), currency: 'USD', source: 'Suscripciones activas · corte actual' },
          commissionsCollected: { current: toNumber(finance.commissions_collected), previous: toNumber(finance.previous_commissions_collected), currency: 'ARS', source: 'Inscripciones cobradas' },
          commissionsReceivable: { current: toNumber(finance.commissions_pending), previous: toNumber(finance.previous_commissions_pending), currency: 'ARS', source: 'Inscripciones pendientes' },
          processedVolume: { current: toNumber(finance.total_volume_paid), previous: toNumber(finance.previous_volume_paid), currency: 'ARS', source: 'Pagos confirmados' },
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
  summary.mergeCells('E2:M3'); summary.getCell('E2').value = 'Reporte de plataforma'; styleCell(summary.getCell('E2'), { fill: XLSX_COLORS.background, font: { size: 28, bold: true }, alignment: { vertical: 'bottom' } });
  summary.mergeCells('E4:M4'); summary.getCell('E4').value = `Últimos ${report.period.months} meses · actualizado el ${xlsxDate(new Date())}`; styleCell(summary.getCell('E4'), { fill: XLSX_COLORS.background, font: { size: 12, color: { argb: XLSX_COLORS.muted } } });
  summary.mergeCells('E5:M5'); summary.getCell('E5').value = 'Preparado para: Superadministración'; styleCell(summary.getCell('E5'), { fill: XLSX_COLORS.background, font: { size: 12, bold: true, color: { argb: XLSX_COLORS.primary } } });
  const metricCards = [
    ['B8:D11', 'MRR', report.metrics.mrr.current, 'USD', 'Suscripciones activas'],
    ['E8:G11', 'Volumen procesado', report.metrics.processedVolume.current, 'ARS', 'Pagos confirmados'],
    ['H8:J11', 'Comisiones cobradas', report.metrics.commissionsCollected.current, 'ARS', 'Ingresos de plataforma'],
    ['K8:M11', 'Organizaciones activas', report.platform.activeOrganizations, null, 'Cuentas con actividad'],
  ];
  metricCards.forEach(([range, label, value, currency, source]) => { const [start, end] = range.split(':'); const startCell = summary.getCell(start); summary.mergeCells(range); startCell.value = { richText: [{ text: `${label}\n`, font: { size: 11, color: { argb: XLSX_COLORS.muted }, bold: true } }, { text: currency ? new Intl.NumberFormat(currency === 'USD' ? 'en-US' : 'es-AR', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value || 0) : String(value || 0), font: { size: 21, bold: true, color: { argb: XLSX_COLORS.primary } } }, { text: `\n${source}`, font: { size: 9, color: { argb: XLSX_COLORS.muted } } }] }; styleCell(startCell, { fill: XLSX_COLORS.surface, alignment: { wrapText: true, indent: 1 } }); const [, startRow] = start.match(/([A-Z]+)(\d+)/); const [, endRow] = end.match(/([A-Z]+)(\d+)/); for (let row = Number(startRow); row <= Number(endRow); row += 1) summary.getRow(row).height = 22; });
  summary.mergeCells('B13:M13'); summary.getCell('B13').value = 'Ingresos y comisiones'; styleCell(summary.getCell('B13'), { fill: XLSX_COLORS.surface, font: { size: 16, bold: true } });
  summary.mergeCells('B14:M14'); summary.getCell('B14').value = 'Volumen procesado (ARS)  ●  Comisiones cobradas (ARS)'; styleCell(summary.getCell('B14'), { fill: XLSX_COLORS.surface, font: { size: 10, color: { argb: XLSX_COLORS.muted } } });
  const trendId = workbook.addImage({ buffer: platformTrendPng(report.monthly || []), extension: 'png' }); summary.addImage(trendId, { tl: { col: 1.05, row: 14.15 }, ext: { width: 1130, height: 292 } });
  summary.mergeCells('B29:M29'); summary.getCell('B29').value = 'El detalle completo y los datos fuente se incluyen en las pestañas Organizaciones, Mensual y Atención.'; styleCell(summary.getCell('B29'), { fill: XLSX_COLORS.background, font: { italic: true, color: { argb: XLSX_COLORS.muted } } });
  summary.mergeCells('B32:M32'); summary.getCell('B32').value = 'IdentifiKte · Datos que conectan oportunidades'; styleCell(summary.getCell('B32'), { fill: XLSX_COLORS.background, font: { size: 10, bold: true, color: { argb: XLSX_COLORS.primary } }, alignment: { horizontal: 'right' } });

  const organizations = workbook.addWorksheet('Organizaciones'); styleWorkbookSheet(organizations);
  organizations.columns = [{ width: 28 }, { width: 17 }, { width: 12 }, { width: 20 }, { width: 18 }, { width: 18 }, { width: 16 }, { width: 21 }];
  organizations.mergeCells('A1:H2'); organizations.getCell('A1').value = 'Rendimiento por organización'; styleCell(organizations.getCell('A1'), { fill: XLSX_COLORS.background, font: { size: 20, bold: true, color: { argb: XLSX_COLORS.primary } } });
  organizations.getCell('A3').value = `Período: últimos ${report.period.months} meses`; styleCell(organizations.getCell('A3'), { fill: XLSX_COLORS.background, font: { color: { argb: XLSX_COLORS.muted } } });
  const orgHeaders = ['Organización', 'Plan', 'Eventos', 'Volumen procesado (ARS)', 'Comisión (ARS)', 'Estado de cobro', 'Estado', 'Última actividad']; const orgHeader = organizations.addRow(orgHeaders); orgHeader.height = 26; orgHeader.eachCell((cell) => styleCell(cell, { fill: 'FF173447', font: { bold: true }, alignment: { horizontal: 'center', wrapText: true } }));
  (report.organizations || []).forEach((organization, index) => { const row = organizations.addRow([organization.orgName, organization.planName, organization.eventCount, organization.totalVolume, organization.platformRevenue, billingLabel(organization.billingStatus), organization.organizationStatus === 'active' ? 'Activa' : organization.organizationStatus, xlsxDate(organization.lastActivity)]); row.height = 22; row.eachCell((cell) => styleCell(cell, { fill: index % 2 ? 'FF0B1A23' : XLSX_COLORS.surface })); row.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' }; row.getCell(4).numFmt = xlsxCurrency('ARS'); row.getCell(5).numFmt = xlsxCurrency('ARS'); const billing = row.getCell(6); billing.font = { name: 'Aptos', bold: true, color: { argb: organization.billingStatus === 'current' ? XLSX_COLORS.primary : organization.billingStatus === 'pending' ? XLSX_COLORS.warning : XLSX_COLORS.danger } }; });
  if (organizations.rowCount > orgHeader.number) organizations.autoFilter = { from: `A${orgHeader.number}`, to: `H${organizations.rowCount}` };

  const monthly = workbook.addWorksheet('Mensual'); styleWorkbookSheet(monthly); monthly.columns = [{ width: 20 }, { width: 24 }, { width: 24 }]; monthly.mergeCells('A1:C2'); monthly.getCell('A1').value = 'Evolución mensual'; styleCell(monthly.getCell('A1'), { fill: XLSX_COLORS.background, font: { size: 20, bold: true, color: { argb: XLSX_COLORS.primary } } }); monthly.addRow(['Mes', 'Volumen procesado (ARS)', 'Comisiones cobradas (ARS)']); monthly.getRow(3).eachCell((cell) => styleCell(cell, { fill: 'FF173447', font: { bold: true }, alignment: { horizontal: 'center' } })); (report.monthly || []).forEach((item, index) => { const row = monthly.addRow([xlsxMonth(item.month), item.volume, item.commissions]); row.eachCell((cell) => styleCell(cell, { fill: index % 2 ? 'FF0B1A23' : XLSX_COLORS.surface })); row.getCell(2).numFmt = xlsxCurrency('ARS'); row.getCell(3).numFmt = xlsxCurrency('ARS'); }); if (monthly.rowCount > 3) monthly.autoFilter = { from: 'A3', to: `C${monthly.rowCount}` };

  const attention = workbook.addWorksheet('Atención'); styleWorkbookSheet(attention); attention.columns = [{ width: 18 }, { width: 28 }, { width: 18 }, { width: 19 }, { width: 18 }, { width: 18 }]; attention.mergeCells('A1:F2'); attention.getCell('A1').value = 'Atención financiera'; styleCell(attention.getCell('A1'), { fill: XLSX_COLORS.background, font: { size: 20, bold: true, color: { argb: XLSX_COLORS.warning } } }); attention.addRow(['Tipo', 'Organización', 'Plan', 'Monto', 'Estado', 'Fecha']); attention.getRow(3).eachCell((cell) => styleCell(cell, { fill: 'FF173447', font: { bold: true }, alignment: { horizontal: 'center' } })); (report.alertDetails || []).forEach((item, index) => { const row = attention.addRow([item.type, item.orgName, item.planName, item.amount, item.status, xlsxDate(item.effectiveAt)]); row.eachCell((cell) => styleCell(cell, { fill: index % 2 ? 'FF0B1A23' : XLSX_COLORS.surface })); row.getCell(4).numFmt = xlsxCurrency(item.currency || 'ARS'); }); if (attention.rowCount > 3) attention.autoFilter = { from: 'A3', to: `F${attention.rowCount}` };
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
    const { page, limit } = normalizeExportQuery(req.query);

    const report = await getFinanceReport({ organizationId: req.user.organizationId });
    const organizationResult = await db.query(
      `SELECT o.name, o.currency,
        COALESCE((p.limits->>'marketplace_fee_percent')::numeric, 8) AS fee_percent
       FROM organizations o
       LEFT JOIN plans p ON p.id = o.active_plan_id
       WHERE o.id = $1`,
      [req.user.organizationId]
    );
    const organization = organizationResult.rows[0] || {};
    report.summary.currency = organization.currency || 'ARS';
    report.summary.feePercent = toNumber(organization.fee_percent || 8);

    return await sendFinanceExport(res, {
      report,
      format: 'xlsx',
      filenameBase: 'reporte-financiero',
      eventPage: page,
      eventLimit: limit,
      branding: {
        organizationName: organization.name || 'Tu organización',
        currency: report.summary.currency,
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
