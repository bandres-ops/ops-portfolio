const db = require('../config/database');

const getRequestIp = (req = {}) => {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }

  return req.ip || req.socket?.remoteAddress || null;
};

const getRequestUserAgent = (req = {}) => req.headers?.['user-agent'] || null;

const recordAuditLog = async ({
  userId = null,
  role = null,
  action,
  entity,
  entityId = null,
  eventId = null,
  organizationId = null,
  ip = null,
  userAgent = null,
  details = {},
  client = null,
}) => {
  if (!action || !entity) {
    return null;
  }

  const executor = client || db;
  const columns = `user_id, role, action, entity, entity_id, event_id, ip, user_agent, details`;
  const values = [userId, role, action, entity, entityId, eventId, ip, userAgent, JSON.stringify(details || {})];
  if (organizationId) {
    await executor.query(
      `INSERT INTO audit_logs (${columns}, organization_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [...values, organizationId]
    );
  } else {
    // Transactional callers retain the tenant default from their explicit
    // database context, preserving the existing service contract.
    await executor.query(
      `INSERT INTO audit_logs (${columns})
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      values
    );
  }

  return true;
};

module.exports = {
  getRequestIp,
  getRequestUserAgent,
  recordAuditLog,
};
