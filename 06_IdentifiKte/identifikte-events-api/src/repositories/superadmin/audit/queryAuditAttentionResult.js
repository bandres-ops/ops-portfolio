const db = require('../../../config/database');
const { auditAttentionSql } = require('../../../services/controllerSupport/superadmin/auditAttentionSql.js');
const queryAuditAttentionResult = async ({ where, params }) => {
  const attentionResult = await db.query(
    `SELECT
         a.id, a.user_id, a.role, a.action, a.entity, a.entity_id, a.event_id,
         a.ip::text AS ip, a.user_agent, a.details, a.timestamp,
         u.full_name AS user_name, u.email AS user_email,
         o.id AS organization_id, o.name AS organization_name,
         e.name AS event_name
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       LEFT JOIN organizations o ON o.id = a.organization_id
       LEFT JOIN events e ON e.id = a.event_id
       ${where ? `${where} AND` : 'WHERE'} ${auditAttentionSql}
       ORDER BY a.timestamp DESC, a.id DESC
       LIMIT 4`,
    params
  );
  return { attentionResult };
};
module.exports = { queryAuditAttentionResult };
