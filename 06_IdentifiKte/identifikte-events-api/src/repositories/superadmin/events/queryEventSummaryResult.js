const db = require('../../../config/database');
const { grossTicketValue } = require('../../../services/metricsDefinitions');
const { paidRegistration } = require('../../../services/metricsDefinitions');
const queryEventSummaryResult = async ({ where, params }) => {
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
  return { summaryResult };
};
module.exports = { queryEventSummaryResult };
