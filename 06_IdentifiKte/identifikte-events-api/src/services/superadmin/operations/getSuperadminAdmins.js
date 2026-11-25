const db = require('../../../config/database');
const executeGetSuperadminAdmins = async (context, { reply, fail }) => {
  try {
    const page = parseInt(context.query.page ?? '1', 10) || 1;
    const limit = parseInt(context.query.limit ?? '20', 10) || 20;
    const { search, status, organizationId, role, securityRisk } = context.query;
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

    reply({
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
            : admin.invitation_expires_at && new Date(admin.invitation_expires_at) > new Date()
            ? 'pending'
            : 'expired',
          lastActivityAt: admin.last_activity_at,
          activeSessions: admin.active_sessions,
          linkedEvents: admin.linked_events,
          organization: admin.organization_id
            ? {
                id: admin.organization_id,
                name: admin.organization_name,
                plan: admin.plan_name,
              }
            : null,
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
    fail(err);
  }
};
module.exports = { executeGetSuperadminAdmins };
