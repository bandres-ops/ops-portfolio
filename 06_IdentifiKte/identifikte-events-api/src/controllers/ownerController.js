const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { paidRegistration, grossTicketValue } = require('../services/metricsDefinitions');

// GET /api/owner/metrics
const getMetrics = async (req, res, next) => {
  try {
    const result = await db.query(`
      WITH u_stats AS (
        SELECT COUNT(id)::int AS total_users, COUNT(id) FILTER (WHERE role = 'admin')::int AS total_admins FROM users
      ),
      e_stats AS (
        SELECT COUNT(id)::int AS total_events, COUNT(id) FILTER (WHERE status = 'active')::int AS active_events FROM events
      ),
      o_stats AS (
        SELECT COUNT(id)::int AS total_organizations FROM organizations
      ),
      r_stats AS (
        SELECT COALESCE(reltuples::bigint, 0) AS total_registrations FROM pg_class WHERE relname = 'registrations_base'
      )
      SELECT * FROM u_stats, e_stats, o_stats, r_stats
    `);

    // monthly usage - registrations in the last 30 days
    const monthlyResult = await db.query(`
      SELECT COUNT(*) AS monthly_registrations
      FROM registrations
      WHERE created_at >= NOW() - INTERVAL '30 days'
    `);

    res.json({
      success: true,
      data: {
        ...result.rows[0],
        ...monthlyResult.rows[0],
      },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/owner/finance
const getFinance = async (req, res, next) => {
  try {
    const result = await db.query(`
      SELECT
        COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
        COALESCE(SUM(${grossTicketValue()}), 0) AS total_income,
        COUNT(*) FILTER (WHERE ${paidRegistration()}) AS total_payments,
        COUNT(*) FILTER (WHERE ${paidRegistration()}) AS total_paid_registrations
      FROM registrations r
      WHERE ${paidRegistration()}
      GROUP BY 1
      ORDER BY 1
    `);

    // Recent payments
    const recentPayments = await db.query(`
      SELECT
        r.id, r.full_name, r.ticket_price, r.paid_at, r.payment_status,
        e.name AS event_name, r.currency
      FROM registrations r
      JOIN events e ON r.event_id = e.id
      WHERE r.payment_status = 'paid'
      ORDER BY r.paid_at DESC
      LIMIT 10
    `);

    res.json({
      success: true,
      data: {
        stats: {
          total_income: result.rows.length > 1 ? null : (Number(result.rows[0]?.total_income || 0)),
          total_payments: result.rows.reduce((sum, row) => sum + Number(row.total_payments || 0), 0),
          total_paid_registrations: result.rows.reduce((sum, row) => sum + Number(row.total_paid_registrations || 0), 0),
          currency: result.rows.length === 1 ? result.rows[0].currency : null,
          mixed_currencies: result.rows.length > 1,
          totals_by_currency: result.rows.map((row) => ({ currency: row.currency, total_income: Number(row.total_income || 0) })),
        },
        recentPayments: recentPayments.rows,
      },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/owner/system-status
const getSystemStatus = async (req, res, next) => {
  try {
    const dbSizeResult = await db.query(`
      SELECT pg_size_pretty(pg_database_size(current_database())) AS db_size
    `);

    let sentEmails = 0;
    let pendingEmails = 0;
    try {
      const emailStats = await db.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'sent') AS sent_emails,
          COUNT(*) FILTER (WHERE status = 'pending') AS pending_emails
        FROM email_jobs
      `);
      sentEmails = emailStats.rows[0].sent_emails;
      pendingEmails = emailStats.rows[0].pending_emails;
    } catch (e) {
      // Ignoramos si la tabla no existe
    }

    res.json({
      success: true,
      data: {
        databaseSize: dbSizeResult.rows[0].db_size,
        emails: {
          sent: sentEmails,
          pending: pendingEmails,
        },
        status: 'Operational',
      },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/owner/activity
const getActivity = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page ?? '1', 10) || 1;
    const limit = parseInt(req.query.limit ?? '20', 10) || 20;
    const offset = (page - 1) * limit;

    const countResult = await db.query(`SELECT COUNT(*) FROM audit_logs`);
    const total = parseInt(countResult.rows[0].count, 10);

    const result = await db.query(
      `SELECT
         a.id,
         a.action,
         a.entity,
         a.timestamp,
         u.email AS user_email,
         u.role AS user_role
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       ORDER BY a.timestamp DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    res.json({
      success: true,
      data: {
        logs: result.rows,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getMetrics,
  getFinance,
  getSystemStatus,
  getActivity,
};
