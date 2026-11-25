const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const executeGetAdminAccount = async (context, { reply, fail }) => {
  try {
    const { id } = context.params;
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
    reply({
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
          organization: account.organization_id
            ? {
                id: account.organization_id,
                name: account.organization_name,
                plan: account.plan_name,
              }
            : null,
        },
        permissions:
          account.role === 'owner'
            ? [
                'Administración total de la organización',
                'Gestión de administradores',
                'Eventos, cobros y reportes',
                'Configuración y seguridad',
              ]
            : [
                'Gestión operativa de eventos',
                'Inscripciones y acreditación',
                'Reportes de la organización',
                'Configuración asignada',
              ],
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
    fail(err);
  }
};
module.exports = { executeGetAdminAccount };
