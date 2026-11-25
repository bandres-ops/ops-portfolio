const db = require('../../../config/database');
const queryEventCountResult = async ({ where, params }) => {
  const countResult = await db.query(
    `SELECT COUNT(DISTINCT e.id)
       FROM events e
       JOIN users u ON e.admin_id = u.id
       LEFT JOIN organizations o ON e.organization_id = o.id
       ${where}`,
    params
  );
  return { countResult };
};
module.exports = { queryEventCountResult };
