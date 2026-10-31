const db = require('../config/database');
const UserRepository = require('../repositories/UserRepository');
const { logger } = require('../config/logger');
const { AppError } = require('../middleware/errorHandler');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { FRONTEND_URL } = require('../config/appConfig');
const { queueAdminWelcomeEmail } = require('../services/adminWelcomeEmail');
const { queuePasswordResetEmail } = require('../services/passwordResetEmail');
const { resolveOrganizationBillingContext, resolveEventBillingContext } = require('../services/billing/planResolutionService');
const { hasFeature, createFeatureUnavailableError } = require('../services/billing/featureEntitlementService');
const { paidRegistration, grossTicketValue } = require('../services/metricsDefinitions');
const { toAdminEventSettings, toAdminEventDto } = require('../dtos/eventSettingsDto');
const { sanitizeIntegrationSettings } = require('../services/eventSettingsService');
const { isDeepStrictEqual } = require('node:util');
const { revokeAllSessionsForUser } = require('../services/refreshSessionStore');

const BCRYPT_ROUNDS = 12;

const normalizeSlug = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '') || 'evento';

const generateSlug = (name) => `${normalizeSlug(name)}-${crypto.randomBytes(3).toString('hex')}`;

// GET /api/superadmin/admins
const getSuperadminAdmins = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page ?? '1', 10) || 1;
    const limit = parseInt(req.query.limit ?? '20', 10) || 20;
    const { search, status, organizationId, role, securityRisk } = req.query;
    const offset = (page - 1) * limit;

    const conditions = [`u.role IN ('admin', 'owner')`];
    const params = [];
    let idx = 1;

    if (organizationId) {
      conditions.push(`u.organization_id = $${idx++}`);
      params.push(organizationId);
    }

    if (role) {
      conditions.push(`u.role = $${idx++}`);
      params.push(role);
    }

    if (status === 'pending') {
      conditions.push('u.email_verified_at IS NULL');
    } else if (status) {
      conditions.push(`u.status = $${idx++}`);
      params.push(status);
    }

    if (securityRisk === 'pending_invitation') {
      conditions.push('u.email_verified_at IS NULL');
    } else if (securityRisk === 'no_2fa') {
      conditions.push('u.mfa_enabled = false');
    } else if (securityRisk === 'inactive_30') {
      conditions.push(`GREATEST(
        COALESCE(u.last_login, u.created_at),
        COALESCE((SELECT MAX(COALESCE(s.last_used_at, s.created_at)) FROM auth_refresh_sessions s WHERE s.user_id = u.id), u.created_at),
        COALESCE((SELECT MAX(a.timestamp) FROM audit_logs a WHERE a.user_id = u.id), u.created_at)
      ) < NOW() - INTERVAL '30 days'`);
    }

    if (search) {
      conditions.push(`(
        u.full_name ILIKE $${idx}
        OR u.email ILIKE $${idx}
        OR COALESCE(o.name, '') ILIKE $${idx}
      )`);
      params.push(`%${search}%`);
      idx++;
    }

    const where = `WHERE ${conditions.join(' AND ')}`;

    const countResult = await db.query(
      `SELECT COUNT(*)
       FROM users u
       LEFT JOIN organizations o ON o.id = u.organization_id
       ${where}`,
      params
    );

    const summaryResult = await db.query(
      `SELECT
         COUNT(*) FILTER (WHERE u.status = 'active')::int AS active,
         COUNT(*) FILTER (WHERE u.email_verified_at IS NULL)::int AS pending,
         COUNT(*) FILTER (WHERE u.mfa_enabled = false)::int AS no_2fa,
         COUNT(*) FILTER (WHERE GREATEST(
           COALESCE(u.last_login, u.created_at),
           COALESCE((SELECT MAX(COALESCE(s.last_used_at, s.created_at)) FROM auth_refresh_sessions s WHERE s.user_id = u.id), u.created_at),
           COALESCE((SELECT MAX(a.timestamp) FROM audit_logs a WHERE a.user_id = u.id), u.created_at)
         ) < NOW() - INTERVAL '30 days')::int AS inactive_30
       FROM users u
       LEFT JOIN organizations o ON o.id = u.organization_id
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
         u.mfa_enabled,
         u.email_verified_at,
         u.last_login,
         u.created_at,
         o.id AS organization_id,
         o.name AS organization_name,
         p.name AS plan_name,
         GREATEST(
           COALESCE(u.last_login, u.created_at),
           COALESCE(session_info.last_activity_at, u.created_at),
           COALESCE(activity.last_activity_at, u.created_at)
         ) AS last_activity_at,
         COALESCE(session_info.active_sessions, 0)::int AS active_sessions,
         COALESCE(linked_events.total, 0)::int AS linked_events,
         invitation.expires_at AS invitation_expires_at
       FROM users u
       LEFT JOIN organizations o ON o.id = u.organization_id
       LEFT JOIN plans p ON p.id = o.active_plan_id
       LEFT JOIN LATERAL (
         SELECT MAX(COALESCE(s.last_used_at, s.created_at)) AS last_activity_at,
                COUNT(*) FILTER (WHERE s.revoked_at IS NULL AND s.expires_at > NOW()) AS active_sessions
         FROM auth_refresh_sessions s WHERE s.user_id = u.id
       ) session_info ON true
       LEFT JOIN LATERAL (
         SELECT MAX(a.timestamp) AS last_activity_at FROM audit_logs a WHERE a.user_id = u.id
       ) activity ON true
       LEFT JOIN LATERAL (
         SELECT COUNT(*) AS total FROM events e
         WHERE e.organization_id = u.organization_id AND e.deleted_at IS NULL
       ) linked_events ON true
       LEFT JOIN LATERAL (
         SELECT prt.expires_at FROM password_reset_tokens prt
         WHERE prt.user_id = u.id AND prt.used_at IS NULL
         ORDER BY prt.requested_at DESC LIMIT 1
       ) invitation ON true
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
          mfaEnabled: admin.mfa_enabled,
          invitationStatus: admin.email_verified_at
            ? 'accepted'
            : (admin.invitation_expires_at && new Date(admin.invitation_expires_at) > new Date() ? 'pending' : 'expired'),
          lastActivityAt: admin.last_activity_at,
          activeSessions: admin.active_sessions,
          linkedEvents: admin.linked_events,
          organization: admin.organization_id ? {
            id: admin.organization_id,
            name: admin.organization_name,
            plan: admin.plan_name,
          } : null,
          createdAt: admin.created_at,
        })),
        summary: {
          active: summaryResult.rows[0].active,
          pending: summaryResult.rows[0].pending,
          no2fa: summaryResult.rows[0].no_2fa,
          inactive30: summaryResult.rows[0].inactive_30,
        },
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

// GET /api/superadmin/admins/:id/account
const getAdminAccount = async (req, res, next) => {
  try {
    const { id } = req.params;
    const accountResult = await db.query(
      `SELECT u.id, u.full_name, u.email, u.role, u.status, u.mfa_enabled,
              u.email_verified_at, u.last_login, u.created_at,
              o.id AS organization_id, o.name AS organization_name, p.name AS plan_name
       FROM users u
       LEFT JOIN organizations o ON o.id = u.organization_id
       LEFT JOIN plans p ON p.id = o.active_plan_id
       WHERE u.id = $1 AND u.role IN ('admin', 'owner')`,
      [id]
    );
    if (!accountResult.rows.length) {
      throw new AppError('Administrador no encontrado', 404, 'ADMIN_NOT_FOUND');
    }

    const [sessionsResult, eventsResult, activityResult] = await Promise.all([
      db.query(
        `SELECT id, created_at, last_used_at, expires_at, revoked_at, revoked_reason,
                COALESCE(last_ip, created_ip)::text AS ip,
                COALESCE(last_user_agent, created_user_agent) AS user_agent
         FROM auth_refresh_sessions
         WHERE user_id = $1
         ORDER BY COALESCE(last_used_at, created_at) DESC
         LIMIT 12`,
        [id]
      ),
      db.query(
        `SELECT e.id, e.name, e.status, e.start_date, e.end_date,
                (e.admin_id = $1) AS is_responsible
         FROM events e
         WHERE e.organization_id = $2 AND e.deleted_at IS NULL
         ORDER BY e.start_date DESC
         LIMIT 20`,
        [id, accountResult.rows[0].organization_id]
      ),
      db.query(
        `SELECT a.id, a.action, a.entity, a.entity_id, a.event_id, a.details,
                a.ip::text AS ip, a.timestamp
         FROM audit_logs a
         WHERE a.user_id = $1 OR a.entity_id = $1
         ORDER BY a.timestamp DESC
         LIMIT 30`,
        [id]
      ),
    ]);

    const account = accountResult.rows[0];
    res.json({
      success: true,
      data: {
        account: {
          id: account.id,
          name: account.full_name,
          email: account.email,
          role: account.role,
          status: account.status,
          mfaEnabled: account.mfa_enabled,
          invitationStatus: account.email_verified_at ? 'accepted' : 'pending',
          lastActivityAt: account.last_login,
          createdAt: account.created_at,
          organization: account.organization_id ? {
            id: account.organization_id,
            name: account.organization_name,
            plan: account.plan_name,
          } : null,
        },
        permissions: account.role === 'owner'
          ? ['Administración total de la organización', 'Gestión de administradores', 'Eventos, cobros y reportes', 'Configuración y seguridad']
          : ['Gestión operativa de eventos', 'Inscripciones y acreditación', 'Reportes de la organización', 'Configuración asignada'],
        sessions: sessionsResult.rows.map((session) => ({
          id: session.id,
          createdAt: session.created_at,
          lastUsedAt: session.last_used_at,
          expiresAt: session.expires_at,
          revokedAt: session.revoked_at,
          revokedReason: session.revoked_reason,
          ip: session.ip,
          userAgent: session.user_agent,
          active: !session.revoked_at && new Date(session.expires_at) > new Date(),
        })),
        events: eventsResult.rows.map((event) => ({
          id: event.id,
          name: event.name,
          status: event.status,
          startDate: event.start_date,
          endDate: event.end_date,
          isResponsible: event.is_responsible,
        })),
        activity: activityResult.rows.map((item) => ({
          id: item.id,
          action: item.action,
          entity: item.entity,
          entityId: item.entity_id,
          eventId: item.event_id,
          details: item.details,
          ip: item.ip,
          timestamp: item.timestamp,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/superadmin/admins/:id/actions
const runAdminAccountAction = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { action } = req.body;
    let emailJob = null;

    const result = await db.withTransaction(async (client) => {
      const targetResult = await client.query(
        `SELECT id, full_name, email, role, status, organization_id
         FROM users WHERE id = $1 AND role IN ('admin', 'owner') FOR UPDATE`,
        [id]
      );
      if (!targetResult.rows.length) {
        throw new AppError('Administrador no encontrado', 404, 'ADMIN_NOT_FOUND');
      }
      const target = targetResult.rows[0];

      if (action === 'resend_invitation') {
        const token = crypto.randomBytes(32).toString('base64url');
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        await client.query('DELETE FROM password_reset_tokens WHERE user_id = $1 AND used_at IS NULL', [id]);
        await client.query(
          `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, organization_id)
           VALUES ($1, $2, NOW() + INTERVAL '7 days', $3)`,
          [id, tokenHash, target.organization_id]
        );
        emailJob = { type: 'welcome', user: target, token };
      } else if (action === 'force_password_change') {
        const token = crypto.randomBytes(32).toString('base64url');
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        const lockedPassword = await bcrypt.hash(crypto.randomBytes(48).toString('base64url'), BCRYPT_ROUNDS);
        await client.query(
          `UPDATE users SET password_hash = $1, token_version = token_version + 1, updated_at = NOW() WHERE id = $2`,
          [lockedPassword, id]
        );
        await revokeAllSessionsForUser(client, id, 'manual_revocation');
        await client.query('DELETE FROM password_reset_tokens WHERE user_id = $1 AND used_at IS NULL', [id]);
        await client.query(
          `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, organization_id)
           VALUES ($1, $2, NOW() + INTERVAL '30 minutes', $3)`,
          [id, tokenHash, target.organization_id]
        );
        emailJob = { type: 'password', user: target, token };
      } else if (action === 'suspend') {
        await client.query(
          `UPDATE users SET status = 'suspended', token_version = token_version + 1, updated_at = NOW() WHERE id = $1`,
          [id]
        );
        await revokeAllSessionsForUser(client, id, 'manual_revocation');
      } else if (action === 'reactivate') {
        await client.query(`UPDATE users SET status = 'active', updated_at = NOW() WHERE id = $1`, [id]);
      } else if (action === 'revoke_sessions') {
        await client.query(`UPDATE users SET token_version = token_version + 1, updated_at = NOW() WHERE id = $1`, [id]);
        await revokeAllSessionsForUser(client, id, 'manual_revocation');
      }

      return { target, action };
    });

    if (emailJob?.type === 'welcome') {
      await queueAdminWelcomeEmail(
        { user: emailJob.user, token: emailJob.token },
        { correlationId: req.correlationId }
      );
    } else if (emailJob?.type === 'password') {
      await queuePasswordResetEmail(
        { user: emailJob.user, token: emailJob.token },
        { correlationId: req.correlationId }
      );
    }

    req.auditEntityId = id;
    req.auditOrganizationId = result.target.organization_id;
    req.auditDetails = { account_action: action, target_email: result.target.email };
    const messages = {
      resend_invitation: 'Invitación reenviada',
      force_password_change: 'Cambio de contraseña solicitado y sesiones revocadas',
      suspend: 'Cuenta suspendida y sesiones revocadas',
      reactivate: 'Cuenta reactivada',
      revoke_sessions: 'Sesiones revocadas',
    };
    res.json({ success: true, message: messages[action] });
  } catch (err) {
    next(err);
  }
};

// GET /api/superadmin/events
const getAllEvents = async (req, res, next) => {
  try {
    const { page = 1, limit = 50, search, status, organizationId, dateFrom, dateTo } = req.query;
    const offset = (page - 1) * limit;

    const conditions = ['e.deleted_at IS NULL'];
    const params = [];
    let idx = 1;

    if (status) {
      conditions.push(`e.status = $${idx++}`);
      params.push(status);
    }
    if (search) {
      conditions.push(`(
        e.name ILIKE $${idx}
        OR COALESCE(o.name, '') ILIKE $${idx}
        OR COALESCE(u.full_name, '') ILIKE $${idx}
        OR COALESCE(u.email, '') ILIKE $${idx}
      )`);
      params.push(`%${search}%`);
      idx++;
    }
    if (organizationId) {
      conditions.push(`e.organization_id = $${idx++}`);
      params.push(organizationId);
    }
    if (dateFrom) {
      conditions.push(`e.start_date >= $${idx++}::date`);
      params.push(dateFrom);
    }
    if (dateTo) {
      conditions.push(`e.start_date < ($${idx++}::date + INTERVAL '1 day')`);
      params.push(dateTo);
    }

    if (['admin', 'owner'].includes(req.user.role)) {
      conditions.push(`e.organization_id = $${idx++}`);
      params.push(req.user.organizationId);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await db.query(
      `SELECT COUNT(DISTINCT e.id)
       FROM events e
       JOIN users u ON e.admin_id = u.id
       LEFT JOIN organizations o ON e.organization_id = o.id
       ${where}`,
      params
    );

    const summaryResult = await db.query(
      `WITH filtered_events AS (
         SELECT e.id, e.status, e.start_date
         FROM events e
         JOIN users u ON e.admin_id = u.id
         LEFT JOIN organizations o ON e.organization_id = o.id
         ${where}
       ), registration_counts AS (
         SELECT r.event_id, COUNT(r.id)::int AS total_registrations
         FROM registrations r
         JOIN filtered_events fe ON fe.id = r.event_id
         GROUP BY r.event_id
       ), revenue_by_currency AS (
         SELECT COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
           SUM(${grossTicketValue()}) FILTER (WHERE ${paidRegistration()}) AS revenue
         FROM registrations r
         JOIN filtered_events fe ON fe.id = r.event_id
         WHERE ${paidRegistration()}
         GROUP BY 1
       )
       SELECT
         COUNT(*) FILTER (WHERE fe.status = 'active')::int AS active_events,
         COUNT(*) FILTER (
           WHERE fe.start_date >= NOW()
             AND fe.start_date < NOW() + INTERVAL '30 days'
             AND fe.status IN ('draft', 'active')
         )::int AS upcoming_30_days,
         COALESCE((SELECT SUM(rc.total_registrations) FROM registration_counts rc), 0)::bigint AS total_registrations,
         CASE WHEN (SELECT COUNT(*) FROM revenue_by_currency) > 1 THEN NULL
              ELSE COALESCE((SELECT MAX(revenue) FROM revenue_by_currency), 0) END AS confirmed_revenue,
         (SELECT COALESCE(jsonb_agg(jsonb_build_object('currency', currency, 'amount', revenue) ORDER BY currency), '[]'::jsonb) FROM revenue_by_currency) AS confirmed_revenue_by_currency,
         (SELECT COUNT(*) FROM revenue_by_currency) > 1 AS mixed_currencies
       FROM filtered_events fe
       LEFT JOIN registration_counts rt ON rt.event_id = fe.id`,
      params
    );

    const result = await db.query(
      `WITH paginated_events AS (
       SELECT e.id, e.name, e.slug, e.status, e.start_date, e.end_date, e.location, e.settings, e.registration_form_schema, e.registration_mode, e.created_at, e.admin_id, e.organization_id
         FROM events e
         JOIN users u ON e.admin_id = u.id
         LEFT JOIN organizations o ON e.organization_id = o.id
         ${where}
         ORDER BY e.created_at DESC
         LIMIT $${idx++} OFFSET $${idx++}
       )
       SELECT
        pe.id, pe.name, pe.slug, pe.status, pe.start_date, pe.end_date, pe.location, pe.settings, pe.registration_form_schema, pe.registration_mode, pe.created_at,
        u.id AS admin_id, u.full_name AS admin_name, u.email AS admin_email,
        o.id AS organization_id, o.name AS organization_name, o.currency AS organization_currency,
        p.id AS plan_id, p.name AS plan_name,
        COALESCE(r.total_registrations, 0)::int AS total_registrations,
        COALESCE(r.total_paid, 0)::int AS total_paid,
        COALESCE(r.total_checkin, 0)::int AS total_checkin,
        r.revenue AS revenue,
        COALESCE(r.revenue_by_currency, '[]'::jsonb) AS revenue_by_currency,
        COALESCE(r.mixed_currencies, FALSE) AS mixed_currencies,
        COALESCE((SELECT jsonb_object_agg(ticket_key, ticket_count) FROM (SELECT COALESCE(additional_data->'ticket_pricing_snapshot'->>'ticket_type_id', ticket_type) AS ticket_key, COUNT(*)::int AS ticket_count FROM registrations WHERE event_id = pe.id AND deleted_at IS NULL AND COALESCE(additional_data->'ticket_pricing_snapshot'->>'ticket_type_id', ticket_type) IS NOT NULL GROUP BY 1) ticket_sales), '{}'::jsonb) AS ticket_type_sales,
        COALESCE(i.open_incidents, 0)::int AS open_incidents,
        activity.action AS last_activity_action,
        activity.timestamp AS last_activity_at
       FROM paginated_events pe
       JOIN users u ON pe.admin_id = u.id
       LEFT JOIN organizations o ON pe.organization_id = o.id
       LEFT JOIN plans p ON o.active_plan_id = p.id
       LEFT JOIN LATERAL (
         SELECT
           (SELECT COUNT(*) FROM registrations count_r WHERE count_r.event_id = pe.id) AS total_registrations,
           (SELECT COUNT(*) FROM registrations paid_r WHERE paid_r.event_id = pe.id AND ${paidRegistration('paid_r')}) AS total_paid,
           (SELECT COUNT(*) FROM registrations checkin_r WHERE checkin_r.event_id = pe.id AND checkin_r.checked_in = TRUE) AS total_checkin,
           CASE WHEN COUNT(*) > 1 THEN NULL ELSE COALESCE(MAX(revenue), 0) END AS revenue,
           COALESCE(jsonb_agg(jsonb_build_object('currency', currency, 'amount', revenue) ORDER BY currency), '[]'::jsonb) AS revenue_by_currency,
           COUNT(*) > 1 AS mixed_currencies
         FROM (
           SELECT COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
             SUM(${grossTicketValue('r')}) FILTER (WHERE ${paidRegistration('r')}) AS revenue
           FROM registrations r
           LEFT JOIN organizations o ON o.id = pe.organization_id
           WHERE r.event_id = pe.id AND ${paidRegistration('r')}
           GROUP BY 1
         ) event_currency_revenue
       ) r ON TRUE
       LEFT JOIN (
         SELECT event_id, COUNT(*) FILTER (WHERE status IN ('OPEN', 'IN_PROGRESS'))::int AS open_incidents
         FROM incidents
         WHERE event_id IN (SELECT id FROM paginated_events)
         GROUP BY event_id
       ) i ON i.event_id = pe.id
       LEFT JOIN LATERAL (
         SELECT a.action, a.timestamp
         FROM audit_logs a
         WHERE a.event_id = pe.id
         ORDER BY a.timestamp DESC
         LIMIT 1
       ) activity ON TRUE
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
          settings: toAdminEventSettings(e.settings, {
            canManagePayments: ['owner', 'superadmin', 'saas_owner'].includes(req.user?.role),
            ticketSoldCounts: e.ticket_type_sales || {},
          }),
          registrationFormSchema: e.registration_form_schema,
          registrationMode: e.registration_mode || 'custom',
          admin: { id: e.admin_id, name: e.admin_name, email: e.admin_email },
          organization: {
            id: e.organization_id,
            name: e.organization_name,
            currency: e.organization_currency || 'ARS',
            plan: e.plan_id ? { id: e.plan_id, name: e.plan_name } : null,
          },
          stats: {
            totalRegistrations: parseInt(e.total_registrations),
            totalPaid: parseInt(e.total_paid),
            totalCheckIn: parseInt(e.total_checkin),
            revenue: e.revenue == null ? null : parseFloat(e.revenue),
            currency: Array.isArray(e.revenue_by_currency) && e.revenue_by_currency.length === 1 ? e.revenue_by_currency[0].currency : null,
            mixedCurrencies: Boolean(e.mixed_currencies),
            revenueByCurrency: e.revenue_by_currency || [],
            openIncidents: parseInt(e.open_incidents, 10),
          },
          activity: e.last_activity_at ? { action: e.last_activity_action, at: e.last_activity_at } : null,
          createdAt: e.created_at,
        })),
        metrics: {
          activeEvents: Number(summaryResult.rows[0]?.active_events || 0),
          upcoming30Days: Number(summaryResult.rows[0]?.upcoming_30_days || 0),
          totalRegistrations: Number(summaryResult.rows[0]?.total_registrations || 0),
          confirmedRevenue: summaryResult.rows[0]?.confirmed_revenue == null ? null : Number(summaryResult.rows[0].confirmed_revenue),
          confirmedRevenueCurrency: summaryResult.rows[0]?.confirmed_revenue_by_currency?.length === 1 ? summaryResult.rows[0].confirmed_revenue_by_currency[0].currency : null,
          confirmedRevenueMixedCurrencies: Boolean(summaryResult.rows[0]?.mixed_currencies),
          confirmedRevenueByCurrency: summaryResult.rows[0]?.confirmed_revenue_by_currency || [],
        },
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

// POST /api/superadmin/events/:eventId/open-operation
const openEventOperation = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const result = await db.query(
      `SELECT e.id, e.name, e.organization_id, o.name AS organization_name
       FROM events e
       LEFT JOIN organizations o ON o.id = e.organization_id
       WHERE e.id = $1 AND e.deleted_at IS NULL
       LIMIT 1`,
      [eventId]
    );

    if (result.rows.length === 0) {
      throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
    }

    const event = result.rows[0];
    req.auditEntityId = event.id;
    req.auditEventId = event.id;
    req.auditOrganizationId = event.organization_id;
    req.auditDetails = {
      event_name: event.name,
      target_organization_id: event.organization_id,
      target_organization_name: event.organization_name,
      access_mode: 'support_read_only_entry',
    };

    res.json({ success: true, data: { eventId: event.id } });
  } catch (err) {
    next(err);
  }
};

// POST /api/superadmin/events
const createEvent = async (req, res, next) => {
  try {
    let { name, description, dates, location, settings, adminId, status, registration_mode } = req.body;
    const canManagePayments = ['owner', 'superadmin', 'saas_owner'].includes(req.user?.role);
    settings = sanitizeIntegrationSettings(settings || {});
    const ticketQuantity = (settings.ticket_types || []).reduce((sum, ticket) => sum + ticket.quantity, 0);
    if (settings.ticket_types && ticketQuantity > Number(settings.capacity || 0)) {
      throw new AppError('La suma de cupos por entrada supera la capacidad total del evento', 400, 'VALIDATION_ERROR');
    }
    if (settings.payment_methods !== undefined && !canManagePayments) {
      throw new AppError('No tenes permisos para configurar cobros', 403, 'FORBIDDEN');
    }

    if (['admin', 'owner'].includes(req.user.role)) {
      adminId = req.user.id;
      status = 'draft'; // Require superadmin approval
    } else {
      status = status || 'active';
    }

    // Comprobar si el plan permite eventos gratuitos
    const allowsFreeEvents = await hasFeature(req.user.organizationId, null, 'FREE_EVENTS');

    const activeTicketPrices = (settings.ticket_types || []).filter((ticket) => ticket.active !== false).map((ticket) => Number(ticket.price));
    const price = activeTicketPrices.length ? (activeTicketPrices.some((value) => value > 0) ? 1 : 0) : Number(settings?.price || 0);
    if (!allowsFreeEvents && status === 'active' && price === 0) {
      throw createFeatureUnavailableError('FREE_EVENTS');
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
    req.auditEventId = result.rows[0].id;
    req.auditOrganizationId = result.rows[0].organization_id;
    req.auditDetails = {
      admin_id: adminId,
      name,
    };

    res.status(201).json({
      success: true,
      data: {
        event: toAdminEventDto(result.rows[0], { canManagePayments }),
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
    const { name, description, dates, location, status, registration_mode } = req.body;
    let { settings } = req.body;
    const canManagePayments = ['owner', 'superadmin', 'saas_owner'].includes(req.user?.role);

    let query = `SELECT * FROM events WHERE id = $1`;
    let queryParams = [eventId];
    if (['admin', 'owner'].includes(req.user.role)) {
      query += ` AND organization_id = $2`;
      queryParams.push(req.user.organizationId);
    }

    const existing = await db.query(query, queryParams);
    if (existing.rows.length === 0) throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
    const existingEvent = existing.rows[0];
    if (settings !== undefined) {
      const submittedSettings = settings;
      const submittedPaymentMethods = Object.prototype.hasOwnProperty.call(submittedSettings, 'payment_methods');
      const sanitizedSettings = sanitizeIntegrationSettings(
        { ...(existingEvent.settings || {}), ...submittedSettings },
        existingEvent.settings || {}
      );
      if (submittedPaymentMethods) {
        const currentPaymentMethods = sanitizeIntegrationSettings(
          { payment_methods: existingEvent.settings?.payment_methods || {} }, existingEvent.settings || {}
        ).payment_methods || {};
        if (!canManagePayments && !isDeepStrictEqual(sanitizedSettings.payment_methods, currentPaymentMethods)) {
          throw new AppError('No tenes permisos para modificar la configuración de cobros', 403, 'FORBIDDEN');
        }
      }
      settings = sanitizedSettings;
      if (Array.isArray(settings.ticket_types)) {
        const submittedIds = new Set(settings.ticket_types.map((ticket) => ticket.id));
        const historicalTypes = (existingEvent.settings?.ticket_types || []).filter((ticket) => !submittedIds.has(ticket.id));
        for (const ticket of historicalTypes) {
          const sold = await db.query(`SELECT COUNT(*)::int AS count FROM registrations WHERE event_id = $1 AND (additional_data->'ticket_pricing_snapshot'->>'ticket_type_id' = $2 OR (additional_data->'ticket_pricing_snapshot'->>'ticket_type_id' IS NULL AND ticket_type = $3)) AND deleted_at IS NULL`, [existingEvent.id, ticket.id, ticket.name]);
          if (Number(sold.rows[0]?.count || 0) > 0) {
            throw new AppError(`La entrada "${ticket.name}" tiene inscripciones asociadas. Desactivala para conservar su historial.`, 409, 'TICKET_TYPE_HAS_HISTORY');
          }
        }
        const configuredTicketQuantity = settings.ticket_types.reduce((sum, ticket) => sum + ticket.quantity, 0);
        if (configuredTicketQuantity > Number(settings.capacity || 0)) {
          throw new AppError('La suma de cupos por entrada supera la capacidad total del evento', 400, 'VALIDATION_ERROR');
        }
        for (const ticket of settings.ticket_types) {
          const sold = await db.query(`SELECT COUNT(*)::int AS count FROM registrations WHERE event_id = $1 AND (additional_data->'ticket_pricing_snapshot'->>'ticket_type_id' = $2 OR (additional_data->'ticket_pricing_snapshot'->>'ticket_type_id' IS NULL AND ticket_type = $3)) AND deleted_at IS NULL`, [existingEvent.id, ticket.id, ticket.name]);
          if (ticket.quantity < Number(sold.rows[0]?.count || 0)) {
            throw new AppError(`El cupo de "${ticket.name}" no puede ser menor que sus inscripciones existentes.`, 409, 'TICKET_CAPACITY_BELOW_SOLD');
          }
        }
      }
    }

    // Keep the public URL aligned with the event name. Preserve the previous
    // slug as an alias so links already shared continue to resolve.
    const nextEventName = typeof name === 'string' ? name.trim() : existingEvent.name;
    const currentSlugBase = String(existingEvent.slug || '').replace(/-[0-9a-f]{6}$/i, '');
    const slugNeedsRefresh = normalizeSlug(nextEventName) !== currentSlugBase;
    const nextSlug = slugNeedsRefresh ? generateSlug(nextEventName) : existingEvent.slug;
    if (slugNeedsRefresh && existingEvent.slug) {
      const settingsForSlug = settings !== undefined ? settings : (existingEvent.settings || {});
      const previousSlugs = Array.isArray(existingEvent.settings?.public_slug_aliases)
        ? existingEvent.settings.public_slug_aliases.filter((slug) => typeof slug === 'string' && slug.length <= 200)
        : [];
      settings = {
        ...settingsForSlug,
        public_slug_aliases: [...new Set([...previousSlugs, existingEvent.slug])],
      };
    }

    // Check plan limits for free events
    const billingContext = await resolveEventBillingContext(existingEvent.id);
    const allowsFreeEvents = billingContext.allowsFreeEvents;

    const newStatus = status !== undefined ? status : existingEvent.status;
    const newSettings = settings !== undefined ? settings : existingEvent.settings;
    const activeTicketPrices = (newSettings.ticket_types || []).filter((ticket) => ticket.active !== false).map((ticket) => Number(ticket.price));
    const price = activeTicketPrices.length ? (activeTicketPrices.some((value) => value > 0) ? 1 : 0) : Number(newSettings?.price || 0);

    if (!allowsFreeEvents && newStatus === 'active' && price === 0) {
      throw createFeatureUnavailableError('FREE_EVENTS');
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
        slug = $9,
        updated_at = NOW()
       WHERE id = $10
       RETURNING *`,
      [name, description, dates?.startDate, dates?.endDate,
       location ? JSON.stringify(location) : null,
       settings ? JSON.stringify(settings) : null,
       status, registration_mode, nextSlug, existingEvent.id]
    );

    const { calculateDiff } = require('../utils/auditUtils');
    const diffConfig = [
      { field: 'name', label: 'Nombre' },
      { field: 'slug', label: 'Enlace público' },
      { field: 'description', label: 'Descripción' },
      { field: 'start_date', label: 'Fecha de inicio' },
      { field: 'end_date', label: 'Fecha de finalización' },
      { field: 'location', label: 'Ubicación', transform: (val) => val?.name || val },
      { field: 'status', label: 'Estado' },
      { field: 'settings', label: 'Configuración', ignoreIfEmpty: true }
    ];

    req.auditEntityId = result.rows[0].id;
    req.auditEventId = result.rows[0].id;
    req.auditOrganizationId = result.rows[0].organization_id;
    req.auditDetails = {
      changed_fields: calculateDiff(
        toAdminEventDto(existingEvent, { canManagePayments }),
        toAdminEventDto(result.rows[0], { canManagePayments }),
        diffConfig
      ),
    };

    res.json({ success: true, data: { event: toAdminEventDto(result.rows[0], { canManagePayments }) } });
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
    const result = await db.query(`${query} RETURNING organization_id`, queryParams);
    if (result.rowCount === 0) throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
    req.auditEntityId = eventId;
    req.auditEventId = eventId;
    req.auditOrganizationId = result.rows[0].organization_id;
    req.auditDetails = {
      changed_fields: ['status'],
      next_status: 'archived',
    };
    res.json({ success: true, message: 'Evento archivado' });
  } catch (err) {
    next(err);
  }
};

const auditFailureSql = `(
  COALESCE(NULLIF(a.details->>'status_code', '')::int, 200) >= 400
  OR LOWER(COALESCE(a.details->>'success', 'true')) = 'false'
  OR COALESCE(a.details->>'error', '') <> ''
  OR LOWER(COALESCE(a.details->>'result', a.details->>'outcome', '')) ~ '(failed|error)'
)`;
const normalizedAuditActionSql = `LOWER(REPLACE(COALESCE(a.action, ''), ' ', '_'))`;
const auditAttentionSql = `(
  ${auditFailureSql}
  OR ${normalizedAuditActionSql} IN (
    'hard_delete_staff', 'delete_organization', 'activate_emergency_control',
    'revoke_emergency_control', 'superadmin_open_event_operation'
  )
  OR (
    ${normalizedAuditActionSql} = 'superadmin_admin_account_action'
    AND LOWER(COALESCE(a.details->>'action', '')) IN ('suspend', 'force_password_change', 'revoke_sessions')
  )
)`;

const isAuditFailure = (details = {}) => Number(details.status_code || 200) >= 400
  || details.success === false
  || Boolean(details.error)
  || /(failed|error)/i.test(String(details.result || details.outcome || ''));

const getAuditAttentionReason = (row) => {
  const details = row.details || {};
  if (isAuditFailure(details)) return 'La acción no terminó correctamente y necesita seguimiento.';
  const action = String(row.action || '').trim().toLowerCase().replaceAll(' ', '_');
  if (action === 'hard_delete_staff') return 'Eliminación irreversible de una cuenta de staff. Conviene confirmar que fue autorizada.';
  if (action === 'delete_organization') return 'Eliminación irreversible de una organización y sus datos asociados.';
  if (action === 'superadmin_open_event_operation') return 'Acceso de soporte a la operación de un evento. Debe tener una justificación válida.';
  if (action.includes('emergency_control')) return 'Cambio de un control de contingencia que puede afectar ventas u operaciones.';
  if (action === 'superadmin_admin_account_action') {
    const accountAction = String(details.action || '').toLowerCase();
    if (accountAction === 'suspend') return 'Suspensión de una cuenta administrativa.';
    if (accountAction === 'force_password_change') return 'Cambio de contraseña obligatorio aplicado por un superadmin.';
    if (accountAction === 'revoke_sessions') return 'Revocación de sesiones activas de una cuenta administrativa.';
  }
  return null;
};

const decorateAuditLog = (row) => ({
  ...row,
  attention_reason: getAuditAttentionReason(row),
  execution_status: isAuditFailure(row.details || {}) ? 'failed' : 'success',
});

// GET /api/superadmin/audit-logs
const getAuditLogs = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 50,
      action,
      entity,
      organizationId,
      eventId,
      search,
      from,
      to,
    } = req.query;

    const offset = (page - 1) * limit;
    // La auditoría global incluye acciones administrativas y operativas de todos los tenants.
    const conditions = ["a.role IS DISTINCT FROM 'staff'"];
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

    if (organizationId) {
      conditions.push(`a.organization_id = $${idx++}`);
      params.push(organizationId);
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
        OR o.name ILIKE $${idx}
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
       LEFT JOIN organizations o ON o.id = a.organization_id
       ${where}`,
      params
    );

    const facetsResult = await db.query(`
      SELECT
        ARRAY_AGG(DISTINCT action ORDER BY action) FILTER (WHERE action IS NOT NULL) AS actions,
        ARRAY_AGG(DISTINCT entity ORDER BY entity) FILTER (WHERE entity IS NOT NULL) AS entities
      FROM audit_logs
      WHERE role IS DISTINCT FROM 'staff'
    `);

    const sensitiveActionSql = `(LOWER(a.action) ~ '(password|plan|support|emergency|delete|suspend|revoke|archive|toggle|reset|refund|chargeback)')`;
    const summaryResult = await db.query(
      `SELECT
         COUNT(*) AS events_today,
         COUNT(*) FILTER (WHERE ${sensitiveActionSql}) AS sensitive_actions,
         COUNT(DISTINCT a.organization_id) AS active_organizations,
         COUNT(*) FILTER (WHERE ${auditAttentionSql}) AS attention_events
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       LEFT JOIN organizations o ON o.id = a.organization_id
       ${where}`,
      params
    );

    let comparison = null;
    if (from && to) {
      const currentFrom = new Date(from);
      const currentTo = new Date(to);
      const duration = currentTo.getTime() - currentFrom.getTime();
      if (Number.isFinite(duration) && duration > 0) {
        const comparisonConditions = ["a.role IS DISTINCT FROM 'staff'", 'a.timestamp >= $1', 'a.timestamp < $2'];
        const comparisonParams = [new Date(currentFrom.getTime() - duration).toISOString(), currentFrom.toISOString()];
        let comparisonIdx = 3;
        if (action) { comparisonConditions.push(`a.action = $${comparisonIdx++}`); comparisonParams.push(action); }
        if (entity) { comparisonConditions.push(`a.entity = $${comparisonIdx++}`); comparisonParams.push(entity); }
        if (organizationId) { comparisonConditions.push(`a.organization_id = $${comparisonIdx++}`); comparisonParams.push(organizationId); }
        if (eventId) { comparisonConditions.push(`a.event_id = $${comparisonIdx++}`); comparisonParams.push(eventId); }
        if (search) {
          comparisonConditions.push(`(u.full_name ILIKE $${comparisonIdx} OR u.email ILIKE $${comparisonIdx} OR o.name ILIKE $${comparisonIdx} OR a.action ILIKE $${comparisonIdx} OR a.entity ILIKE $${comparisonIdx} OR COALESCE(a.ip::text, '') ILIKE $${comparisonIdx} OR COALESCE(a.user_agent, '') ILIKE $${comparisonIdx})`);
          comparisonParams.push(`%${search}%`);
        }
        const comparisonResult = await db.query(
          `SELECT COUNT(*) AS events, COUNT(*) FILTER (WHERE ${sensitiveActionSql}) AS sensitive_actions, COUNT(DISTINCT a.organization_id) AS active_organizations, COUNT(*) FILTER (WHERE ${auditAttentionSql}) AS attention_events
           FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id LEFT JOIN organizations o ON o.id = a.organization_id
           WHERE ${comparisonConditions.join(' AND ')}`,
          comparisonParams
        );
        comparison = comparisonResult.rows[0] || null;
      }
    }

    const attentionResult = await db.query(
      `SELECT
         a.id, a.user_id, a.role, a.action, a.entity, a.entity_id, a.event_id,
         a.ip::text AS ip, a.user_agent, a.details, a.timestamp,
         u.full_name AS user_name, u.email AS user_email,
         o.id AS organization_id, o.name AS organization_name,
         e.name AS event_name
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       LEFT JOIN organizations o ON o.id = a.organization_id
       LEFT JOIN events e ON e.id = a.event_id
       ${where ? `${where} AND` : 'WHERE'} ${auditAttentionSql}
       ORDER BY a.timestamp DESC, a.id DESC
       LIMIT 4`,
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
         o.id AS organization_id,
         o.name AS organization_name,
         e.name AS event_name
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       LEFT JOIN organizations o ON o.id = a.organization_id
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
        logs: result.rows.map(decorateAuditLog),
        summary: {
          eventsToday: Number(summaryResult.rows[0]?.events_today || 0),
          sensitiveActions: Number(summaryResult.rows[0]?.sensitive_actions || 0),
          activeOrganizations: Number(summaryResult.rows[0]?.active_organizations || 0),
          attentionEvents: Number(summaryResult.rows[0]?.attention_events || 0),
          previous: comparison ? {
            eventsToday: Number(comparison.events || 0),
            sensitiveActions: Number(comparison.sensitive_actions || 0),
            activeOrganizations: Number(comparison.active_organizations || 0),
            attentionEvents: Number(comparison.attention_events || 0),
          } : null,
        },
        attention: attentionResult.rows.map(decorateAuditLog),
        facets: {
          actions: facetsResult.rows[0]?.actions || [],
          entities: facetsResult.rows[0]?.entities || [],
        },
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
      WITH revenue_by_currency AS (
        SELECT COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
          SUM(${grossTicketValue('r')}) AS amount
        FROM registrations r
        WHERE ${paidRegistration('r')} ${isAdminOrOwner ? 'AND r.event_id IN (SELECT id FROM events WHERE organization_id = $1)' : ''}
        GROUP BY 1
      )
      SELECT
        (SELECT COUNT(*) FROM events ${adminFilter}) AS active_events,
        (SELECT COUNT(*) FROM registrations ${adminEventFilter}) AS total_registrations,
        CASE WHEN (SELECT COUNT(*) FROM revenue_by_currency) > 1 THEN NULL ELSE COALESCE((SELECT MAX(amount) FROM revenue_by_currency), 0) END AS monthly_revenue,
        (SELECT COALESCE(jsonb_agg(jsonb_build_object('currency', currency, 'amount', amount) ORDER BY currency), '[]'::jsonb) FROM revenue_by_currency) AS revenue_by_currency,
        (SELECT COUNT(*) FROM revenue_by_currency) > 1 AS mixed_currencies,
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
    const { fullName, email, password, organizationId, role = 'admin' } = req.body;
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
       VALUES ($1, $2, $3, $4, 'active', $5)
       RETURNING id, full_name, email, role, status, created_at`,
      [fullName.trim(), normalizedEmail, passwordHash, role, organizationId]
    );
    
    await db.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, organization_id)
       VALUES ($1, $2, $3, $4)`,
      [result.rows[0].id, tokenHash, expiresAt, organizationId]
    );

    const newAdmin = result.rows[0];

    req.auditEntityId = newAdmin.id;
    req.auditOrganizationId = organizationId;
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
      `SELECT id, email, organization_id FROM users WHERE id = $1 AND role IN ('admin', 'owner')`,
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
    req.auditOrganizationId = existing.rows[0].organization_id;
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
      `SELECT id, status, organization_id FROM users WHERE id = $1 AND role IN ('admin', 'owner')`,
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
    req.auditOrganizationId = current.organization_id;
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

    const conditions = ['o.deleted_at IS NULL', `o.name != 'Default Organization'`];
    const params = [];
    let idx = 1;

    if (search) {
      conditions.push(`o.name ILIKE $${idx++}`);
      params.push(`%${search}%`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await db.query(
      `SELECT COUNT(*) FROM organizations o ${where}`,
      params
    );

    const result = await db.query(
      `SELECT o.*,
        GREATEST(
          o.updated_at,
          COALESCE((SELECT MAX(a.timestamp) FROM audit_logs a WHERE a.organization_id = o.id), o.updated_at),
          COALESCE((SELECT MAX(e.updated_at) FROM events e WHERE e.organization_id = o.id), o.updated_at),
          COALESCE((SELECT MAX(r.updated_at) FROM registrations r INNER JOIN events e ON e.id = r.event_id WHERE e.organization_id = o.id), o.updated_at),
          COALESCE((SELECT MAX(el.created_at) FROM email_logs el WHERE el.organization_id = o.id), o.updated_at),
          COALESCE((SELECT MAX(pay.created_at) FROM payments pay WHERE pay.organization_id = o.id), o.updated_at)
        ) AS last_activity_at
       FROM organizations o
       ${where}
       ORDER BY o.name ASC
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

// GET /api/superadmin/platform-health
// Reports the current state of the services this application can observe directly.
const getPlatformHealth = async (req, res, next) => {
  try {
    const startedAt = Date.now();
    const [databaseCheck, emailCheck, paymentCheck] = await Promise.allSettled([
      db.query('SELECT 1'),
      db.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'failed' AND created_at >= NOW() - interval '24 hours') AS failed_last_24h,
          MAX(created_at) FILTER (WHERE status = 'sent') AS last_sent_at
        FROM email_logs
      `),
      db.query(`
        SELECT COUNT(*) FILTER (WHERE status = 'failed' AND created_at >= NOW() - interval '24 hours') AS failed_last_24h
        FROM payments
      `),
    ]);

    const databaseAvailable = databaseCheck.status === 'fulfilled' && databaseCheck.value.rowCount === 1;
    const emailAvailable = emailCheck.status === 'fulfilled';
    const paymentsAvailable = paymentCheck.status === 'fulfilled';
    const email = emailAvailable ? (emailCheck.value.rows[0] || {}) : {};
    const payments = paymentsAvailable ? (paymentCheck.value.rows[0] || {}) : {};
    const emailFailures = Number(email.failed_last_24h || 0);
    const paymentFailures = Number(payments.failed_last_24h || 0);
    const responseTimeMs = Date.now() - startedAt;
    const services = {
      platform: {
        operational: databaseAvailable,
        observable: true,
        detail: databaseAvailable ? 'Servicios centrales disponibles' : 'No se pudo validar la base de datos',
      },
      api: {
        operational: databaseAvailable && responseTimeMs < 2000,
        observable: true,
        detail: databaseAvailable ? `${responseTimeMs} ms de respuesta` : 'Respuesta parcial: base de datos no disponible',
      },
      email: {
        operational: emailAvailable && emailFailures === 0,
        observable: emailAvailable,
        detail: !emailAvailable ? 'No se pudo consultar el registro de entregas' : emailFailures ? `${emailFailures} correo${emailFailures === 1 ? '' : 's'} fallido${emailFailures === 1 ? '' : 's'} en 24 h` : 'Sin errores de envío en las últimas 24 h',
        failedLast24h: emailFailures,
        lastSentAt: email.last_sent_at || null,
      },
      payments: {
        operational: paymentsAvailable && paymentFailures === 0,
        observable: paymentsAvailable,
        detail: !paymentsAvailable ? 'No se pudo consultar el registro de cobros' : paymentFailures ? `${paymentFailures} pago${paymentFailures === 1 ? '' : 's'} fallido${paymentFailures === 1 ? '' : 's'} en 24 h` : 'Sin fallos de cobro en las últimas 24 h',
        failedLast24h: paymentFailures,
      },
    };

    const failedNotificationsResult = await Promise.allSettled([db.query(`
      SELECT el.id, el.to_email, el.subject, el.provider, el.error_message, el.created_at,
        o.name AS organization_name
      FROM email_logs el
      LEFT JOIN organizations o ON o.id = el.organization_id
      WHERE el.status = 'failed' AND el.created_at >= NOW() - interval '24 hours'
      ORDER BY el.created_at DESC
      LIMIT 50
    `)]);
    const failedNotifications = failedNotificationsResult[0].status === 'fulfilled'
      ? failedNotificationsResult[0].value.rows
      : [];

    const operational = Object.values(services).every((service) => service.operational);
    res.json({
      success: true,
      data: {
        status: operational ? 'operational' : 'degraded',
        checkedAt: new Date().toISOString(),
        services,
        failedNotifications,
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
    req.auditOrganizationId = newOrg.id;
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
    req.auditOrganizationId = organizationId;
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
    req.auditOrganizationId = id;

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
    req.auditOrganizationId = id;
    req.auditEntityId = id;
    req.auditDetails = { previous_status: org.rows[0].status, next_status: newStatus };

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

    req.auditOrganizationId = id;
    req.auditEntityId = id;

    res.json({ success: true, message: 'Organización eliminada (soft-delete)' });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSuperadminAdmins,
  getAdminAccount,
  runAdminAccountAction,
  getAllEvents,
  openEventOperation,
  createEvent,
  updateEvent,
  deleteEvent,
  getStats,
  getAuditLogs,
  createAdmin,
  updateAdmin,
  toggleAdminStatus,
  getOrganizations,
  getPlatformHealth,
  createOrganization,
  updateOrganization,
  toggleOrganizationStatus,
  deleteOrganization,
  createOwner,
};
