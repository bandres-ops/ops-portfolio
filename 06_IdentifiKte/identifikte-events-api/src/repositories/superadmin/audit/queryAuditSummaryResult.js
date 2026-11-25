const db = require('../../../config/database');
const { auditAttentionSql } = require('../../../services/controllerSupport/superadmin/auditAttentionSql.js');
const queryAuditSummaryResult = async ({ sensitiveActionSql, where, params }) => {
  const summaryResult = await db.query(
    `SELECT
         COUNT(*) AS events_today,
         COUNT(*) FILTER (WHERE ${sensitiveActionSql}) AS sensitive_actions,
         COUNT(DISTINCT a.organization_id) AS active_organizations,
         COUNT(*) FILTER (WHERE ${auditAttentionSql}) AS attention_events
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       LEFT JOIN organizations o ON o.id = a.organization_id
       ${where}`,
    params
  );
  return { summaryResult };
};
module.exports = { queryAuditSummaryResult };
