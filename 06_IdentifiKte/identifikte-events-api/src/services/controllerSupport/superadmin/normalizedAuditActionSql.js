const normalizedAuditActionSql = `LOWER(REPLACE(COALESCE(a.action, ''), ' ', '_'))`;
module.exports = { normalizedAuditActionSql };
