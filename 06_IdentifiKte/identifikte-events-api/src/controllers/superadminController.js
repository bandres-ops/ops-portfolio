const db = require('../config/database');
const UserRepository = require('../repositories/UserRepository');
const { logger } = require('../config/logger');
const { AppError } = require('../middleware/errorHandler');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { FRONTEND_URL } = require('../config/appConfig');
const { queueAdminWelcomeEmail } = require('../services/adminWelcomeEmail');
const { resolveOrganizationBillingContext, resolveEventBillingContext } = require('../services/billing/planResolutionService');
const { hasFeature } = require('../services/billing/featureEntitlementService');
const { paidRegistration, grossTicketValue } = require('../services/metricsDefinitions');

const BCRYPT_ROUNDS = 12;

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
    const page = parseInt(req.query.page ?? '1', 10) || 1;
    const limit = parseInt(req.query.limit ?? '20', 10) || 20;
    const { search, status } = req.query;
    const offset = (page - 1) * limit;

    const conditions = [`u.role IN ('admin', 'owner')`];
    const params = [];
    let idx = 1;

    if (status) {
      conditions.push(`u.status = $${idx++}`);
      params.push(status);
    }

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
    const { page = 1, limit = 50, search, status } = req.query;
    const offset = (page - 1) * limit;

    const conditions = ['e.deleted_at IS NULL'];
    const params = [];
    let idx = 1;

    if (status) {
      conditions.push(`e.status = $${idx++}`);
      params.push(status);
    }
    if (search) {
      conditions.push(`e.name ILIKE $${idx++}`);
      params.push(`%${search}%`);
    }

    if (['admin', 'owner'].includes(req.user.role)) {
      conditions.push(`e.organization_id = $${idx++}`);
      params.push(req.user.organizationId);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await db.query(
      `SELECT COUNT(*) FROM events e ${where}`,
      params
    );

    const result = await db.query(
      `WITH paginated_events AS (
         SELECT e.id, e.name, e.slug, e.status, e.start_date, e.end_date, e.location, e.settings, e.registration_form_schema, e.registration_mode, e.created_at, e.admin_id, e.organization_id
         FROM events e
         ${where}
         ORDER BY e.created_at DESC
         LIMIT $${idx++} OFFSET $${idx++}
       )
       SELECT
        pe.id, pe.name, pe.slug, pe.status, pe.start_date, pe.end_date, pe.location, pe.settings, pe.registration_form_schema, pe.registration_mode, pe.created_at,
        u.id AS admin_id, u.full_name AS admin_name, u.email AS admin_email,
        o.id AS organization_id, o.name AS organization_name, o.currency AS organization_currency,
        COALESCE(r.total_registrations, 0)::int AS total_registrations,
        COALESCE(r.total_paid, 0)::int AS total_paid,
        COALESCE(r.total_checkin, 0)::int AS total_checkin,
        COALESCE(r.revenue, 0) AS revenue
       FROM paginated_events pe
       JOIN users u ON pe.admin_id = u.id
       LEFT JOIN organizations o ON pe.organization_id = o.id
       LEFT JOIN (
         SELECT event_id,
           COUNT(id) AS total_registrations,
           COUNT(id) FILTER (WHERE ${paidRegistration()}) AS total_paid,
           COUNT(id) FILTER (WHERE checked_in = true) AS total_checkin,
           SUM(${grossTicketValue()}) FILTER (WHERE ${paidRegistration()}) AS revenue
         FROM registrations r
         WHERE event_id IN (SELECT id FROM paginated_events)
         GROUP BY event_id
       ) r ON r.event_id = pe.id
       ORDER BY pe.created_at DESC`,
      [...params, limit, offset]
    );

    const total = parseInt(countResult.rows[0].count);

    const payload = {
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
          registrationMode: e.registration_mode || 'custom',
          admin: { id: e.admin_id, name: e.admin_name, email: e.admin_email },
          organization: { id: e.organization_id, name: e.organization_name, currency: e.organization_currency || 'ARS' },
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
    };

    res.json(payload);
  } catch (err) {
    next(err);
  }
};

// POST /api/superadmin/events
const createEvent = async (req, res, next) => {
  try {
    let { name, description, dates, location, settings, adminId, status, registration_mode } = req.body;

    if (['admin', 'owner'].includes(req.user.role)) {
      adminId = req.user.id;
      status = 'draft'; // Require superadmin approval
    } else {
      status = status || 'active';
    }

    // Comprobar si el plan permite eventos gratuitos
    const allowsFreeEvents = await hasFeature(req.user.organizationId, null, 'FREE_EVENTS');

    const price = Number(settings?.price || 0);
    if (!allowsFreeEvents && status === 'active' && price === 0) {
      throw new AppError('Los eventos gratuitos requieren Pro o Enterprise. Configura un precio mayor a $0 o actualiza tu plan.', 403, 'FEATURE_NOT_AVAILABLE');
    }

    // Verificar que el admin existe
    const adminCheck = await db.query(`SELECT id FROM users WHERE id = $1 AND role IN ('admin', 'owner')`, [adminId]);
    if (adminCheck.rows.length === 0) {
      throw new AppError('Admin no encontrado', 404, 'ADMIN_NOT_FOUND');
    }

    const slug = generateSlug(name);

    const result = await db.query(
      `INSERT INTO events (superadmin_id, admin_id, name, description, slug, start_date, end_date, location, settings, status, organization_id, registration_mode)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
      [req.user.id, adminId, name, description, slug, dates.startDate, dates.endDate,
       JSON.stringify(location || {}), JSON.stringify(settings || {}), status, req.user.organizationId, registration_mode || 'custom']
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
    const { name, description, dates, location, settings, status, registration_mode } = req.body;

    let query = `SELECT * FROM events WHERE id = $1`;
    let queryParams = [eventId];
    if (['admin', 'owner'].includes(req.user.role)) {
      query += ` AND organization_id = $2`;
      queryParams.push(req.user.organizationId);
    }

    const existing = await db.query(query, queryParams);
    if (existing.rows.length === 0) throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
    const existingEvent = existing.rows[0];

    // Check plan limits for free events
    const billingContext = await resolveEventBillingContext(existingEvent.id);
    const allowsFreeEvents = billingContext.allowsFreeEvents;

    const newStatus = status !== undefined ? status : existingEvent.status;
    const newSettings = settings !== undefined ? settings : existingEvent.settings;
    const price = Number(newSettings?.price || 0);

    if (!allowsFreeEvents && newStatus === 'active' && price === 0) {
      throw new AppError('Los eventos gratuitos requieren Pro o Enterprise. Configura un precio mayor a $0 o actualiza tu plan.', 403, 'FEATURE_NOT_AVAILABLE');
    }

    const result = await db.query(
      `UPDATE events SET
        name = COALESCE($1, name),
        description = COALESCE($2, description),
        start_date = COALESCE($3, start_date),
        end_date = COALESCE($4, end_date),
        location = COALESCE($5::jsonb, location),
        settings = COALESCE($6::jsonb, settings),
        status = COALESCE($7, status),
        registration_mode = COALESCE($8, registration_mode),
        updated_at = NOW()
       WHERE id = $9
       RETURNING *`,
      [name, description, dates?.startDate, dates?.endDate,
       location ? JSON.stringify(location) : null,
       settings ? JSON.stringify(settings) : null,
       status, registration_mode, existingEvent.id]
    );

    const { calculateDiff } = require('../utils/auditUtils');
    const diffConfig = [
      { field: 'name', label: 'Nombre' },
      { field: 'description', label: 'Descripción' },
      { field: 'start_date', label: 'Fecha de inicio' },
      { field: 'end_date', label: 'Fecha de finalización' },
      { field: 'location', label: 'Ubicación', transform: (val) => val?.name || val },
      { field: 'status', label: 'Estado' },
      { field: 'settings', label: 'Configuración', ignoreIfEmpty: true }
    ];

    req.auditEntityId = result.rows[0].id;
    req.auditDetails = {
      changed_fields: calculateDiff(existingEvent, result.rows[0], diffConfig),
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
    let query = `UPDATE events SET status = 'archived', deleted_at = NOW(), updated_at = NOW() WHERE id = $1`;
    let queryParams = [eventId];
    if (['admin', 'owner'].includes(req.user.role)) {
      query += ` AND organization_id = $2`;
      queryParams.push(req.user.organizationId);
    }
    const result = await db.query(query, queryParams);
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
    // SuperAdmin audit: solo acciones a nivel organización (sin event_id) y nunca del staff
    const conditions = ["a.role IS DISTINCT FROM 'staff'", "a.event_id IS NULL"];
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
    const isAdminOrOwner = ['admin', 'owner'].includes(req.user.role);
    const adminFilter = isAdminOrOwner ? `WHERE organization_id = $1` : '';
    const params = isAdminOrOwner ? [req.user.organizationId] : [];
    const adminEventFilter = isAdminOrOwner ? `WHERE event_id IN (SELECT id FROM events WHERE organization_id = $1)` : '';
    const result = await db.query(`
      SELECT
        (SELECT COUNT(*) FROM events ${adminFilter}) AS active_events,
        (SELECT COUNT(*) FROM registrations ${adminEventFilter}) AS total_registrations,
        (SELECT COALESCE(SUM(${grossTicketValue()}), 0) FROM registrations r WHERE ${paidRegistration()} ${isAdminOrOwner ? 'AND event_id IN (SELECT id FROM events WHERE organization_id = $1)' : ''}) AS monthly_revenue,
        (SELECT COUNT(*) FROM registrations r WHERE ${paidRegistration()} ${isAdminOrOwner ? 'AND event_id IN (SELECT id FROM events WHERE organization_id = $1)' : ''}) * 100.0 /
          NULLIF((SELECT COUNT(*) FROM registrations r ${adminEventFilter}), 0) AS payment_rate
    `, params);

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
};

// POST /api/superadmin/admins
const createAdmin = async (req, res, next) => {
  try {
    const { fullName, email, password } = req.body;
    const normalizedEmail = email.toLowerCase();
    const token = crypto.randomBytes(32).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const existing = await db.query(
      `SELECT id FROM users WHERE email = $1`,
      [normalizedEmail]
    );
    if (existing.rows.length > 0) {
      throw new AppError('Ya existe un usuario con ese email', 409, 'EMAIL_ALREADY_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const result = await db.query(
      `INSERT INTO users (full_name, email, password_hash, role, status, organization_id)
       VALUES ($1, $2, $3, 'admin', 'active', $4)
       RETURNING id, full_name, email, role, status, created_at`,
      [fullName.trim(), normalizedEmail, passwordHash, req.user.organizationId]
    );
    
    await db.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, organization_id)
       VALUES ($1, $2, $3, $4)`,
      [result.rows[0].id, tokenHash, expiresAt, req.user.organizationId]
    );

    const newAdmin = result.rows[0];

    req.auditEntityId = newAdmin.id;
    req.auditDetails = { email: newAdmin.email, full_name: newAdmin.full_name };

    // Encolar email de bienvenida (no bloquea la respuesta)
    queueAdminWelcomeEmail(
      { user: newAdmin, token },
      { correlationId: req.correlationId }
    ).catch((err) => {
      logger.error({ err, userId: newAdmin.id }, 'Error encolando admin welcome email');
    });

    res.status(201).json({
      success: true,
      data: {
        admin: {
          id: newAdmin.id,
          name: newAdmin.full_name,
          email: newAdmin.email,
          role: newAdmin.role,
          status: newAdmin.status,
          createdAt: newAdmin.created_at,
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/superadmin/admins/:id
const updateAdmin = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { fullName, email, password } = req.body;

    const existing = await db.query(
      `SELECT id, email FROM users WHERE id = $1 AND role IN ('admin', 'owner')`,
      [id]
    );
    if (existing.rows.length === 0) {
      throw new AppError('Administrador no encontrado', 404, 'ADMIN_NOT_FOUND');
    }

    if (email) {
      const normalizedEmail = email.toLowerCase();
      const emailConflict = await db.query(
        `SELECT id FROM users WHERE email = $1 AND id != $2`,
        [normalizedEmail, id]
      );
      if (emailConflict.rows.length > 0) {
        throw new AppError('Ya existe un usuario con ese email', 409, 'EMAIL_ALREADY_EXISTS');
      }
    }

    let passwordHash = null;
    if (password) {
      passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    }

    const result = await db.query(
      `UPDATE users SET
         full_name     = COALESCE($1, full_name),
         email         = COALESCE($2, email),
         password_hash = COALESCE($3, password_hash),
         updated_at    = NOW()
       WHERE id = $4
       RETURNING id, full_name, email, role, status, created_at, updated_at`,
      [
        fullName?.trim() ?? null,
        email?.toLowerCase() ?? null,
        passwordHash,
        id,
      ]
    );

    const updated = result.rows[0];
    req.auditEntityId = updated.id;
    req.auditDetails = { changed_fields: Object.keys(req.body) };

    res.json({
      success: true,
      data: {
        admin: {
          id: updated.id,
          name: updated.full_name,
          email: updated.email,
          role: updated.role,
          status: updated.status,
          createdAt: updated.created_at,
          updatedAt: updated.updated_at,
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/superadmin/admins/:id  (soft-delete: togglea status)
const toggleAdminStatus = async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await db.query(
      `SELECT id, status FROM users WHERE id = $1 AND role IN ('admin', 'owner')`,
      [id]
    );
    if (existing.rows.length === 0) {
      throw new AppError('Administrador no encontrado', 404, 'ADMIN_NOT_FOUND');
    }

    const current = existing.rows[0];
    const nextStatus = current.status === 'active' ? 'inactive' : 'active';

    const result = await db.query(
      `UPDATE users SET status = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, full_name, email, role, status, updated_at`,
      [nextStatus, id]
    );

    const updated = result.rows[0];
    req.auditEntityId = updated.id;
    req.auditDetails = { previous_status: current.status, next_status: nextStatus };

    res.json({
      success: true,
      data: {
        admin: {
          id: updated.id,
          name: updated.full_name,
          email: updated.email,
          role: updated.role,
          status: updated.status,
          updatedAt: updated.updated_at,
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/superadmin/organizations
const getOrganizations = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page ?? '1', 10) || 1;
    const limit = parseInt(req.query.limit ?? '20', 10) || 20;
    const { search } = req.query;
    const offset = (page - 1) * limit;

    const conditions = ['deleted_at IS NULL', `name != 'Default Organization'`];
    const params = [];
    let idx = 1;

    if (search) {
      conditions.push(`name ILIKE $${idx++}`);
      params.push(`%${search}%`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await db.query(
      `SELECT COUNT(*) FROM organizations ${where}`,
      params
    );

    const result = await db.query(
      `SELECT *
       FROM organizations
       ${where}
       ORDER BY name ASC
       LIMIT $${idx++} OFFSET $${idx++}`,
      [...params, limit, offset]
    );

    const total = parseInt(countResult.rows[0].count, 10);

    res.json({
      success: true,
      data: {
        organizations: result.rows,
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

// POST /api/superadmin/organizations
const createOrganization = async (req, res, next) => {
  try {
    const { name, planId, ownerFullName, ownerEmail, ownerPassword, currency = 'ARS' } = req.body;
    const normalizedEmail = ownerEmail.toLowerCase();
    const verificationToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(verificationToken).digest('hex');
    const existing = await db.query(`SELECT id FROM users WHERE email = $1`, [normalizedEmail]);
    if (existing.rows.length > 0) {
      throw new AppError('Ya existe un usuario con ese email', 409, 'EMAIL_ALREADY_EXISTS');
    }

    // Start a transaction since we are inserting into multiple tables
    const client = await db.pool.connect();
    let newOrg;
    let newOwner;

    try {
      await client.query('BEGIN');

      const result = await client.query(
        `INSERT INTO organizations (name, active_plan_id, currency)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [name.trim(), planId, currency]
      );

      newOrg = result.rows[0];

      if (planId) {
        await client.query(
          `INSERT INTO subscriptions (organization_id, plan_id, status, current_period_start, current_period_end)
           VALUES ($1, $2, 'active', NOW(), NOW() + INTERVAL '1 month')`,
          [newOrg.id, planId]
        );
      }

      const passwordHash = await bcrypt.hash(ownerPassword, BCRYPT_ROUNDS);
      const ownerResult = await client.query(
        `INSERT INTO users (full_name, email, password_hash, role, status, organization_id, email_verification_token_hash, email_verification_expires_at)
         VALUES ($1, $2, $3, 'owner', 'active', $4, $5, NOW() + INTERVAL '24 hours')
         RETURNING id, full_name, email, role, status, organization_id, created_at`,
        [ownerFullName, normalizedEmail, passwordHash, newOrg.id, tokenHash]
      );
      newOwner = ownerResult.rows[0];

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    req.auditEntityId = newOrg.id;
    req.auditDetails = { name: newOrg.name };

    res.status(201).json({
      success: true,
      data: {
        organization: newOrg,
        owner: newOwner,
      },
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/superadmin/organizations/:id/owner
const createOwner = async (req, res, next) => {
  try {
    const { id: organizationId } = req.params;
    const { fullName, email, password } = req.body;
    const normalizedEmail = email.toLowerCase();
    const token = crypto.randomBytes(32).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const orgCheck = await db.query(`SELECT id FROM organizations WHERE id = $1`, [organizationId]);
    if (orgCheck.rows.length === 0) {
      throw new AppError('Organización no encontrada', 404, 'ORG_NOT_FOUND');
    }

    const existing = await db.query(
      `SELECT id FROM users WHERE email = $1`,
      [normalizedEmail]
    );
    if (existing.rows.length > 0) {
      throw new AppError('Ya existe un usuario con ese email', 409, 'EMAIL_ALREADY_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const result = await db.query(
      `INSERT INTO users (full_name, email, password_hash, role, status, organization_id)
       VALUES ($1, $2, $3, 'owner', 'active', $4)
       RETURNING id, full_name, email, role, status, organization_id, created_at`,
      [fullName.trim(), normalizedEmail, passwordHash, organizationId]
    );

    await db.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, organization_id)
       VALUES ($1, $2, $3, $4)`,
      [result.rows[0].id, tokenHash, expiresAt, organizationId]
    );

    const newOwner = result.rows[0];

    req.auditEntityId = newOwner.id;
    req.auditDetails = { email: newOwner.email, full_name: newOwner.full_name, organization_id: organizationId };

    queueAdminWelcomeEmail(
      {
        user: newOwner,
        token,
      },
      { correlationId: req.correlationId }
    ).catch((err) => {
      console.error('Error encolando owner welcome email', { err, userId: newOwner.id });
    });

    res.status(201).json({
      success: true,
      data: {
        owner: newOwner,
      },
    });
  } catch (err) {
    next(err);
  }
};

const updateOrganization = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, active_plan_id, currency, plan_overrides } = req.body;

    const org = await db.query('SELECT * FROM organizations WHERE id = $1 AND deleted_at IS NULL', [id]);
    if (org.rows.length === 0) {
      throw new AppError('Organización no encontrada', 404);
    }

    const updates = [];
    const values = [];
    let idx = 1;

    if (name) {
      updates.push(`name = $${idx++}`);
      values.push(name.trim());
    }
    if (active_plan_id !== undefined) {
      updates.push(`active_plan_id = $${idx++}`);
      values.push(active_plan_id || null);
    }
    if (currency) {
      updates.push(`currency = $${idx++}`);
      values.push(currency);
    }
    if (plan_overrides !== undefined) {
      if (!plan_overrides || typeof plan_overrides !== 'object' || Array.isArray(plan_overrides)) {
        throw new AppError('plan_overrides debe ser un objeto JSON', 400, 'VALIDATION_ERROR');
      }
      updates.push(`plan_overrides = $${idx++}::jsonb`);
      values.push(JSON.stringify(plan_overrides));
    }

    if (updates.length === 0) {
      return res.json({ success: true, data: org.rows[0] });
    }

    updates.push(`updated_at = NOW()`);
    values.push(id);

    const result = await db.query(
      `UPDATE organizations SET ${updates.join(', ')} WHERE id = $${idx} RETURNING *`,
      values
    );

    const { calculateDiff } = require('../utils/auditUtils');
    const diffConfig = [
      { field: 'name', label: 'Nombre' },
      { field: 'active_plan_id', label: 'Plan Activo' },
      { field: 'currency', label: 'Moneda' },
      { field: 'plan_overrides', label: 'Overrides comerciales' }
    ];

    req.auditDetails = {
      changed_fields: calculateDiff(org.rows[0], result.rows[0], diffConfig),
    };

    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    next(error);
  }
};

const toggleOrganizationStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const org = await db.query('SELECT * FROM organizations WHERE id = $1 AND deleted_at IS NULL', [id]);
    if (org.rows.length === 0) {
      throw new AppError('Organización no encontrada', 404);
    }

    const newStatus = org.rows[0].status === 'active' ? 'suspended' : 'active';

    const result = await db.query(
      'UPDATE organizations SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [newStatus, id]
    );

    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    next(error);
  }
};

const deleteOrganization = async (req, res, next) => {
  try {
    const { id } = req.params;
    
    // Soft delete organization
    const result = await db.query(
      'UPDATE organizations SET deleted_at = NOW(), status = $1, updated_at = NOW() WHERE id = $2 AND deleted_at IS NULL RETURNING *',
      ['deleted', id]
    );

    if (result.rows.length === 0) {
      throw new AppError('Organización no encontrada', 404);
    }

    res.json({ success: true, message: 'Organización eliminada (soft-delete)' });
  } catch (error) {
    next(error);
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
  createAdmin,
  updateAdmin,
  toggleAdminStatus,
  getOrganizations,
  createOrganization,
  updateOrganization,
  toggleOrganizationStatus,
  deleteOrganization,
  createOwner,
};

