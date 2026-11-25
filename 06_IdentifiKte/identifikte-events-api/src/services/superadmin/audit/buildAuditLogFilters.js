const buildAuditLogFilters = ({ context }) => {
  const { page = 1, limit = 50, action, entity, organizationId, eventId, search, from, to } = context.query;

  const offset = (page - 1) * limit;
  // La auditoría global incluye acciones administrativas y operativas de todos los tenants.
  const conditions = ["a.role IS DISTINCT FROM 'staff'"];
  const params = [];
  let idx = 1;

  if (action) {
    conditions.push(`a.action = $${idx++}`);
    params.push(action);
  }

  if (entity) {
    conditions.push(`a.entity = $${idx++}`);
    params.push(entity);
  }

  if (organizationId) {
    conditions.push(`a.organization_id = $${idx++}`);
    params.push(organizationId);
  }

  if (eventId) {
    conditions.push(`a.event_id = $${idx++}`);
    params.push(eventId);
  }

  if (from) {
    conditions.push(`a.timestamp >= $${idx++}`);
    params.push(from);
  }

  if (to) {
    conditions.push(`a.timestamp <= $${idx++}`);
    params.push(to);
  }

  if (search) {
    conditions.push(`(
        u.full_name ILIKE $${idx}
        OR u.email ILIKE $${idx}
        OR o.name ILIKE $${idx}
        OR a.action ILIKE $${idx}
        OR a.entity ILIKE $${idx}
        OR COALESCE(a.ip::text, '') ILIKE $${idx}
        OR COALESCE(a.user_agent, '') ILIKE $${idx}
      )`);
    params.push(`%${search}%`);
    idx++;
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return {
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
  };
};
module.exports = { buildAuditLogFilters };
