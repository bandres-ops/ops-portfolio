const db = require('../../../config/database');
const { paidRegistration } = require('../../../services/metricsDefinitions');
const { grossTicketValue } = require('../../../services/metricsDefinitions');
const queryEventResult = async ({ where, idx, params, limit, offset }) => {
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
           (SELECT COUNT(*) FROM registrations paid_r WHERE paid_r.event_id = pe.id AND ${paidRegistration(
             'paid_r'
           )}) AS total_paid,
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
  return { result };
};
module.exports = { queryEventResult };
