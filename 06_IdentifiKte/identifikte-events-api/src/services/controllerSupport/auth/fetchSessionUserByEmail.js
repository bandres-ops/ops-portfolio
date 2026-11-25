const db = require('../../../config/database');
const fetchSessionUserByEmail = async (email) => {
  const result = await db.query(
    `SELECT u.*,
      (SELECT s.event_id
       FROM staff s
       WHERE s.user_id = u.id AND s.status = 'active'
       ORDER BY s.created_at DESC
       LIMIT 1) AS staff_event_id,
      (SELECT e.id
       FROM events e
       WHERE e.admin_id = u.id
       ORDER BY e.created_at DESC
       LIMIT 1) AS admin_event_id,
      o.branding as org_branding,
      o.name as org_name,
      COALESCE(p.name, active_plan.name) as org_plan_name,
      u.onboarding_started_at, u.onboarding_completed_at, u.onboarding_current_step,
      u.onboarding_completed_steps, u.onboarding_dismissed, u.onboarding_dont_show_again,
      u.onboarding_last_seen_version
     FROM users u
     LEFT JOIN organizations o ON u.organization_id = o.id
     LEFT JOIN subscriptions sub ON sub.organization_id = o.id AND sub.status = 'active'
     LEFT JOIN plans p ON p.id = sub.plan_id
     LEFT JOIN plans active_plan ON active_plan.id = o.active_plan_id
     WHERE u.email = $1 AND u.status = 'active'
     LIMIT 1`,
    [email.toLowerCase()]
  );

  return result.rows[0];
};
module.exports = { fetchSessionUserByEmail };
