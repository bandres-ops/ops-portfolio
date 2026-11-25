const { buildEventListPayload } = require('../events/buildEventListPayload.js');
const { queryEventResult } = require('../../../repositories/superadmin/events/queryEventResult.js');
const {
  queryEventSummaryResult,
} = require('../../../repositories/superadmin/events/queryEventSummaryResult.js');
const { queryEventCountResult } = require('../../../repositories/superadmin/events/queryEventCountResult.js');

const executeGetAllEvents = async (context, { reply, fail }) => {
  try {
    const { page = 1, limit = 50, search, status, organizationId, dateFrom, dateTo } = context.query;
    const offset = (page - 1) * limit;

    const conditions = ['e.deleted_at IS NULL'];
    const params = [];
    let idx = 1;

    if (status) {
      conditions.push(`e.status = $${idx++}`);
      params.push(status);
    }
    if (search) {
      conditions.push(`(
        e.name ILIKE $${idx}
        OR COALESCE(o.name, '') ILIKE $${idx}
        OR COALESCE(u.full_name, '') ILIKE $${idx}
        OR COALESCE(u.email, '') ILIKE $${idx}
      )`);
      params.push(`%${search}%`);
      idx++;
    }
    if (organizationId) {
      conditions.push(`e.organization_id = $${idx++}`);
      params.push(organizationId);
    }
    if (dateFrom) {
      conditions.push(`e.start_date >= $${idx++}::date`);
      params.push(dateFrom);
    }
    if (dateTo) {
      conditions.push(`e.start_date < ($${idx++}::date + INTERVAL '1 day')`);
      params.push(dateTo);
    }

    if (['admin', 'owner'].includes(context.user.role)) {
      conditions.push(`e.organization_id = $${idx++}`);
      params.push(context.user.organizationId);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const { countResult } = await queryEventCountResult({ where, params });

    const { summaryResult } = await queryEventSummaryResult({ where, params });

    const { result } = await queryEventResult({ where, idx, params, limit, offset });

    const total = parseInt(countResult.rows[0].count);

    const { payload } = buildEventListPayload({ result, context, summaryResult, page, limit, total });

    reply(payload);
  } catch (err) {
    fail(err);
  }
};
module.exports = { executeGetAllEvents };
