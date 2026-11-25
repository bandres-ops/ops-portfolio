const { buildAuditLogPayload } = require('../audit/buildAuditLogPayload.js');
const { queryAuditResult } = require('../../../repositories/superadmin/audit/queryAuditResult.js');
const {
  queryAuditAttentionResult,
} = require('../../../repositories/superadmin/audit/queryAuditAttentionResult.js');
const {
  queryAuditSummaryResult,
} = require('../../../repositories/superadmin/audit/queryAuditSummaryResult.js');
const {
  queryAuditFacetsResult,
} = require('../../../repositories/superadmin/audit/queryAuditFacetsResult.js');
const { queryAuditCountResult } = require('../../../repositories/superadmin/audit/queryAuditCountResult.js');
const { buildAuditLogFilters } = require('../audit/buildAuditLogFilters.js');
const db = require('../../../config/database');
const { auditAttentionSql } = require('../../controllerSupport/superadmin/auditAttentionSql.js');

const executeGetAuditLogs = async (context, { reply, fail }) => {
  try {
    const {
      page,
      limit,
      offset,
      params,
      idx,
      where,
      from,
      to,
      action,
      entity,
      organizationId,
      eventId,
      search,
    } = buildAuditLogFilters({ context });

    const { countResult } = await queryAuditCountResult({ where, params });

    const { facetsResult } = await queryAuditFacetsResult();

    const sensitiveActionSql = `(LOWER(a.action) ~ '(password|plan|support|emergency|delete|suspend|revoke|archive|toggle|reset|refund|chargeback)')`;
    const { summaryResult } = await queryAuditSummaryResult({ sensitiveActionSql, where, params });

    let comparison = null;
    if (from && to) {
      const currentFrom = new Date(from);
      const currentTo = new Date(to);
      const duration = currentTo.getTime() - currentFrom.getTime();
      if (Number.isFinite(duration) && duration > 0) {
        const comparisonConditions = [
          "a.role IS DISTINCT FROM 'staff'",
          'a.timestamp >= $1',
          'a.timestamp < $2',
        ];
        const comparisonParams = [
          new Date(currentFrom.getTime() - duration).toISOString(),
          currentFrom.toISOString(),
        ];
        let comparisonIdx = 3;
        if (action) {
          comparisonConditions.push(`a.action = $${comparisonIdx++}`);
          comparisonParams.push(action);
        }
        if (entity) {
          comparisonConditions.push(`a.entity = $${comparisonIdx++}`);
          comparisonParams.push(entity);
        }
        if (organizationId) {
          comparisonConditions.push(`a.organization_id = $${comparisonIdx++}`);
          comparisonParams.push(organizationId);
        }
        if (eventId) {
          comparisonConditions.push(`a.event_id = $${comparisonIdx++}`);
          comparisonParams.push(eventId);
        }
        if (search) {
          comparisonConditions.push(
            `(u.full_name ILIKE $${comparisonIdx} OR u.email ILIKE $${comparisonIdx} OR o.name ILIKE $${comparisonIdx} OR a.action ILIKE $${comparisonIdx} OR a.entity ILIKE $${comparisonIdx} OR COALESCE(a.ip::text, '') ILIKE $${comparisonIdx} OR COALESCE(a.user_agent, '') ILIKE $${comparisonIdx})`
          );
          comparisonParams.push(`%${search}%`);
        }
        const comparisonResult = await db.query(
          `SELECT COUNT(*) AS events, COUNT(*) FILTER (WHERE ${sensitiveActionSql}) AS sensitive_actions, COUNT(DISTINCT a.organization_id) AS active_organizations, COUNT(*) FILTER (WHERE ${auditAttentionSql}) AS attention_events
           FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id LEFT JOIN organizations o ON o.id = a.organization_id
           WHERE ${comparisonConditions.join(' AND ')}`,
          comparisonParams
        );
        comparison = comparisonResult.rows[0] || null;
      }
    }

    const { attentionResult } = await queryAuditAttentionResult({ where, params });

    const { result } = await queryAuditResult({ where, idx, params, limit, offset });

    const total = parseInt(countResult.rows[0].count, 10);

    reply(
      buildAuditLogPayload({
        result,
        summaryResult,
        comparison,
        attentionResult,
        facetsResult,
        page,
        limit,
        total,
      })
    );
  } catch (err) {
    fail(err);
  }
};
module.exports = { executeGetAuditLogs };
