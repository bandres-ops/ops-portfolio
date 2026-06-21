const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const crypto = require('crypto');
const { FRONTEND_URL } = require('../config/appConfig');

const generateSlug = (name) => {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim() + '-' + crypto.randomBytes(3).toString('hex');
};

// GET /api/superadmin/admins
const getSuperadminAdmins = async (req, res, next) => {
  try {
    const { page, limit, search } = req.query;
    const offset = (page - 1) * limit;

    const conditions = [`u.role = 'admin'`];
    const params = [];
    let idx = 1;

    if (search) {
      conditions.push(`(
        u.full_name ILIKE $${idx}
        OR u.email ILIKE $${idx}
      )`);
      params.push(`%${search}%`);
      idx++;
    }

    const where = `WHERE ${conditions.join(' AND ')}`;

    const countResult = await db.query(
      `SELECT COUNT(*)
       FROM users u
       ${where}`,
      params
    );

    const result = await db.query(
      `SELECT
         u.id,
         u.full_name,
         u.email,
         u.role,
         u.status,
         u.created_at
       FROM users u
       ${where}
       ORDER BY u.full_name ASC, u.email ASC
       LIMIT $${idx++} OFFSET $${idx++}`,
      [...params, limit, offset]
    );

    const total = parseInt(countResult.rows[0].count, 10);

    res.json({
      success: true,
      data: {
        admins: result.rows.map((admin) => ({
          id: admin.id,
          name: admin.full_name,
          email: admin.email,
          role: admin.role,
          status: admin.status,
          createdAt: admin.created_at,
        })),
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

// GET /api/superadmin/events
const getAllEvents = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, status, search } = req.query;
    const offset = (page - 1) * limit;

    let conditions = [];
    let params = [];
    let idx = 1;

    if (status) {
      conditions.push(`e.status = $${idx++}`);
      params.push(status);
    }
    if (search) {
      conditions.push(`e.name ILIKE $${idx++}`);
      params.push(`%${search}%`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await db.query(
      `SELECT COUNT(*) FROM events e ${where}`,
      params
    );

    const result = await db.query(
      `SELECT
        e.id, e.name, e.slug, e.status, e.start_date, e.end_date, e.location, e.settings, e.registration_form_schema, e.created_at,
        u.id AS admin_id, u.full_name AS admin_name, u.email AS admin_email,
        (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS total_registrations,
        (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.payment_status = 'paid') AS total_paid,
        (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.checked_in = true) AS total_checkin,
        (SELECT COALESCE(SUM(r.ticket_price), 0) FROM registrations r WHERE r.event_id = e.id AND r.payment_status = 'paid') AS revenue
       FROM events e
       JOIN users u ON e.admin_id = u.id
       ${where}
       ORDER BY e.created_at DESC
       LIMIT $${idx++} OFFSET $${idx++}`,
      [...params, limit, offset]
    );

    const total = parseInt(countResult.rows[0].count);

    res.json({
      success: true,
      data: {
        events: result.rows.map((e) => ({
          id: e.id,
          name: e.name,
          slug: e.slug,
          status: e.status,
          dates: { startDate: e.start_date, endDate: e.end_date },
          location: e.location,
          settings: e.settings,
          registrationFormSchema: e.registration_form_schema,
          admin: { id: e.admin_id, name: e.admin_name, email: e.admin_email },
          stats: {
            totalRegistrations: parseInt(e.total_registrations),
            totalPaid: parseInt(e.total_paid),
            totalCheckIn: parseInt(e.total_checkin),
            revenue: parseFloat(e.revenue),
          },
          createdAt: e.created_at,
        })),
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

// POST /api/superadmin/events
const createEvent = async (req, res, next) => {
  try {
    const { name, description, dates, location, settings, adminId } = req.body;

    // Verificar que el admin existe
    const adminCheck = await db.query(`SELECT id FROM users WHERE id = $1 AND role = 'admin'`, [adminId]);
    if (adminCheck.rows.length === 0) {
      throw new AppError('Admin no encontrado', 404, 'ADMIN_NOT_FOUND');
    }

    const slug = generateSlug(name);

    const result = await db.query(
      `INSERT INTO events (superadmin_id, admin_id, name, description, slug, start_date, end_date, location, settings, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'active')
       RETURNING *`,
      [req.user.id, adminId, name, description, slug, dates.startDate, dates.endDate,
       JSON.stringify(location || {}), JSON.stringify(settings || {})]
    );

    req.auditEntityId = result.rows[0].id;
    req.auditDetails = {
      admin_id: adminId,
      name,
    };

    res.status(201).json({
      success: true,
      data: {
        event: result.rows[0],
        adminAccess: {
          baseUrl: `${FRONTEND_URL}/event/${result.rows[0].id}`,
          credentialsEmail: 'Credenciales enviadas al admin',
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/superadmin/events/:eventId
const updateEvent = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { name, description, dates, location, settings, status } = req.body;

    const existing = await db.query(`SELECT id FROM events WHERE id = $1`, [eventId]);
    if (existing.rows.length === 0) throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');

    const result = await db.query(
      `UPDATE events SET
        name = COALESCE($1, name),
        description = COALESCE($2, description),
        start_date = COALESCE($3, start_date),
        end_date = COALESCE($4, end_date),
        location = COALESCE($5::jsonb, location),
        settings = COALESCE($6::jsonb, settings),
        status = COALESCE($7, status),
        updated_at = NOW()
       WHERE id = $8
       RETURNING *`,
      [name, description, dates?.startDate, dates?.endDate,
       location ? JSON.stringify(location) : null,
       settings ? JSON.stringify(settings) : null,
       status, eventId]
    );

    req.auditEntityId = result.rows[0].id;
    req.auditDetails = {
      changed_fields: Object.keys(req.body || {}),
    };

    res.json({ success: true, data: { event: result.rows[0] } });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/superadmin/events/:eventId
const deleteEvent = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const result = await db.query(`UPDATE events SET status = 'archived', updated_at = NOW() WHERE id = $1`, [eventId]);
    if (result.rowCount === 0) throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
    req.auditEntityId = eventId;
    req.auditDetails = {
      changed_fields: ['status'],
      next_status: 'archived',
    };
    res.json({ success: true, message: 'Evento archivado' });
  } catch (err) {
    next(err);
  }
};

// GET /api/superadmin/audit-logs
const getAuditLogs = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 50,
      action,
      entity,
      eventId,
      search,
      from,
      to,
    } = req.query;

    const offset = (page - 1) * limit;
    const conditions = [];
    const params = [];
    let idx = 1;

    if (action) {
      conditions.push(`a.action = $${idx++}`);
      params.push(action);
    }

    if (entity) {
      conditions.push(`a.entity = $${idx++}`);
      params.push(entity);
    }

    if (eventId) {
      conditions.push(`a.event_id = $${idx++}`);
      params.push(eventId);
    }

    if (from) {
      conditions.push(`a.timestamp >= $${idx++}`);
      params.push(from);
    }

    if (to) {
      conditions.push(`a.timestamp <= $${idx++}`);
      params.push(to);
    }

    if (search) {
      conditions.push(`(
        u.full_name ILIKE $${idx}
        OR u.email ILIKE $${idx}
        OR a.action ILIKE $${idx}
        OR a.entity ILIKE $${idx}
        OR COALESCE(a.ip::text, '') ILIKE $${idx}
        OR COALESCE(a.user_agent, '') ILIKE $${idx}
      )`);
      params.push(`%${search}%`);
      idx++;
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await db.query(
      `SELECT COUNT(*)
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       ${where}`,
      params
    );

    const result = await db.query(
      `SELECT
         a.id,
         a.user_id,
         a.role,
         a.action,
         a.entity,
         a.entity_id,
         a.event_id,
         a.ip::text AS ip,
         a.user_agent,
         a.details,
         a.timestamp,
         u.full_name AS user_name,
         u.email AS user_email,
         e.name AS event_name
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       LEFT JOIN events e ON e.id = a.event_id
       ${where}
       ORDER BY a.timestamp DESC, a.id DESC
       LIMIT $${idx++} OFFSET $${idx++}`,
      [...params, limit, offset]
    );

    const total = parseInt(countResult.rows[0].count, 10);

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

// GET /api/superadmin/stats
const getStats = async (req, res, next) => {
  try {
    const result = await db.query(`
      SELECT
        (SELECT COUNT(*) FROM events WHERE status = 'active') AS active_events,
        (SELECT COUNT(*) FROM registrations) AS total_registrations,
        (SELECT COALESCE(SUM(ticket_price), 0) FROM registrations WHERE payment_status = 'paid'
          AND created_at >= date_trunc('month', NOW())) AS monthly_revenue,
        (SELECT COUNT(*) FROM registrations WHERE payment_status = 'paid') * 100.0 /
          NULLIF((SELECT COUNT(*) FROM registrations), 0) AS payment_rate
    `);

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getSuperadminAdmins,
  getAllEvents,
  createEvent,
  updateEvent,
  deleteEvent,
  getStats,
  getAuditLogs,
};
