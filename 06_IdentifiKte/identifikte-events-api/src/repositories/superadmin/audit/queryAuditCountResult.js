const db = require('../../../config/database');
const queryAuditCountResult = async ({ where, params }) => {
  const countResult = await db.query(
    `SELECT COUNT(*)
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       LEFT JOIN organizations o ON o.id = a.organization_id
       ${where}`,
    params
  );
  return { countResult };
};
module.exports = { queryAuditCountResult };
