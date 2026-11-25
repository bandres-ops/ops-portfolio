const { decorateAuditLog } = require('../../controllerSupport/superadmin/decorateAuditLog.js');
const buildAuditLogPayload = ({
  result,
  summaryResult,
  comparison,
  attentionResult,
  facetsResult,
  page,
  limit,
  total,
}) => ({
  success: true,
  data: {
    logs: result.rows.map(decorateAuditLog),
    summary: {
      eventsToday: Number(summaryResult.rows[0]?.events_today || 0),
      sensitiveActions: Number(summaryResult.rows[0]?.sensitive_actions || 0),
      activeOrganizations: Number(summaryResult.rows[0]?.active_organizations || 0),
      attentionEvents: Number(summaryResult.rows[0]?.attention_events || 0),
      previous: comparison
        ? {
            eventsToday: Number(comparison.events || 0),
            sensitiveActions: Number(comparison.sensitive_actions || 0),
            activeOrganizations: Number(comparison.active_organizations || 0),
            attentionEvents: Number(comparison.attention_events || 0),
          }
        : null,
    },
    attention: attentionResult.rows.map(decorateAuditLog),
    facets: {
      actions: facetsResult.rows[0]?.actions || [],
      entities: facetsResult.rows[0]?.entities || [],
    },
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  },
});
module.exports = { buildAuditLogPayload };
