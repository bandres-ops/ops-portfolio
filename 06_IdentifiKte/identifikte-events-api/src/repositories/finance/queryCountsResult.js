const db = require('../../config/database');
const queryCountsResult = ({ organizationWhere, params }) =>
  db.query(
    `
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
      `,
    params
  );
module.exports = { queryCountsResult };
