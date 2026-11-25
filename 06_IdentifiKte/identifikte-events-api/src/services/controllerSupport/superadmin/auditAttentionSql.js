const { auditFailureSql } = require('./auditFailureSql.js');
const { normalizedAuditActionSql } = require('./normalizedAuditActionSql.js');
const auditAttentionSql = `(
  ${auditFailureSql}
  OR ${normalizedAuditActionSql} IN (
    'hard_delete_staff', 'delete_organization', 'activate_emergency_control',
    'revoke_emergency_control', 'superadmin_open_event_operation'
  )
  OR (
    ${normalizedAuditActionSql} = 'superadmin_admin_account_action'
    AND LOWER(COALESCE(a.details->>'action', '')) IN ('suspend', 'force_password_change', 'revoke_sessions')
  )
)`;
module.exports = { auditAttentionSql };
