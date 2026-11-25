const { getAuditAttentionReason } = require('./getAuditAttentionReason.js');
const { isAuditFailure } = require('./isAuditFailure.js');
const decorateAuditLog = (row) => ({
  ...row,
  attention_reason: getAuditAttentionReason(row),
  execution_status: isAuditFailure(row.details || {}) ? 'failed' : 'success',
});
module.exports = { decorateAuditLog };
