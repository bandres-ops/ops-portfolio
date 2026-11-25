const db = require('../../../config/database');
const queryAuditFacetsResult = async () => {
  const facetsResult = await db.query(`
      SELECT
        ARRAY_AGG(DISTINCT action ORDER BY action) FILTER (WHERE action IS NOT NULL) AS actions,
        ARRAY_AGG(DISTINCT entity ORDER BY entity) FILTER (WHERE entity IS NOT NULL) AS entities
      FROM audit_logs
      WHERE role IS DISTINCT FROM 'staff'
    `);
  return { facetsResult };
};
module.exports = { queryAuditFacetsResult };
