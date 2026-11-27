const db = require('../../config/database');
const queryPlanResult = ({ organizationWhere, params }) =>
  db.query(
    `
        SELECT p.id AS plan_id, p.name AS plan_name, p.billing_mode,
          COUNT(DISTINCT o.id) AS organizations
        FROM plans p
        LEFT JOIN organizations o ON o.active_plan_id = p.id
          AND ${organizationWhere}
        GROUP BY p.id, p.name
        ORDER BY CASE p.name WHEN 'Standard' THEN 1 WHEN 'Starter' THEN 1 WHEN 'Pro' THEN 2 WHEN 'Enterprise' THEN 3 ELSE 4 END, p.name
      `,
    params
  );
module.exports = { queryPlanResult };
