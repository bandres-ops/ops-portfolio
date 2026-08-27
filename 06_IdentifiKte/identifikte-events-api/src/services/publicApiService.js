const crypto = require('crypto');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EVENT_STATUSES = ['draft', 'active', 'finished', 'archived'];
const INCIDENT_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CANCELLED'];
const INCIDENT_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

const publicError = (message, statusCode, code) => new AppError(message, statusCode, code);
const assertUuid = (value, field) => { if (!UUID_RE.test(String(value || ''))) throw publicError(`El campo ${field} no es válido.`, 400, 'invalid_request'); };
const parseLimit = (value) => {
  if (value === undefined) return DEFAULT_LIMIT;
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) throw publicError(`limit debe ser un entero entre 1 y ${MAX_LIMIT}.`, 400, 'invalid_request');
  return limit;
};
const parseDate = (value, field) => {
  if (value === undefined) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw publicError(`${field} debe ser una fecha ISO 8601 válida.`, 400, 'invalid_request');
  return date.toISOString();
};
const assertAllowedQuery = (query, allowed) => {
  const unknown = Object.keys(query || {}).filter((key) => !allowed.includes(key));
  if (unknown.length) throw publicError(`Parámetro no soportado: ${unknown[0]}.`, 400, 'invalid_request');
};
const cursorSecret = () => String(process.env.API_KEY_HASH_SECRET || '');
const filterHash = (filters = {}) => crypto.createHash('sha256').update(JSON.stringify(filters, Object.keys(filters).sort())).digest('hex');
const encodeCursor = (payload) => {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', cursorSecret()).update(body).digest('base64url');
  return `${body}.${signature}`;
};
const decodeCursor = (value, resource, organizationId = null, filters = {}) => {
  if (!value || !cursorSecret()) throw publicError('El cursor no es válido.', 400, 'invalid_request');
  const [body, signature] = String(value).split('.');
  if (!body || !signature) throw publicError('El cursor no es válido.', 400, 'invalid_request');
  const expected = crypto.createHmac('sha256', cursorSecret()).update(body).digest('base64url');
  if (signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) throw publicError('El cursor no es válido.', 400, 'invalid_request');
  let parsed;
  try { parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { throw publicError('El cursor no es válido.', 400, 'invalid_request'); }
  if (parsed.resource !== resource || !parsed.createdAt || !UUID_RE.test(parsed.id) || (organizationId && parsed.organizationId !== organizationId) || (parsed.filterHash && parsed.filterHash !== filterHash(filters))) throw publicError('El cursor no es válido.', 400, 'invalid_request');
  return parsed;
};
const page = (rows, limit, resource, organizationId, filters = {}) => {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const last = items[items.length - 1];
  return { items, pagination: { next_cursor: hasMore ? encodeCursor({ resource, organizationId, filterHash: filterHash(filters), createdAt: last.created_at || last.createdAt, id: last.id }) : null, has_more: hasMore } };
};

const eventDto = (row) => ({ id: row.id, name: row.name, status: row.status, startsAt: row.start_date, endsAt: row.end_date, createdAt: row.created_at, updatedAt: row.updated_at, registrationCount: Number(row.registration_count || 0) });
const registrationDto = (row) => ({ id: row.id, eventId: row.event_id, status: row.status || row.payment_status || null, ticketType: row.ticket_type, paymentStatus: row.payment_status, createdAt: row.created_at, approvedAt: row.approved_at || null, checkedInAt: row.checked_in_at || null });
const checkinDto = (row) => ({ id: row.id, eventId: row.event_id, registrationId: row.registration_id, checkedInAt: row.scanned_at, status: 'CHECKED_IN' });
const incidentDto = (row) => ({ id: row.id, eventId: row.event_id, type: row.type, severity: row.severity, status: row.status, title: row.title, occurredAt: row.occurred_at, resolvedAt: row.resolved_at || null });

const listEvents = async ({ organizationId, query = {} }) => db.withTenantTransaction(organizationId, async (client) => {
  assertAllowedQuery(query, ['limit', 'cursor', 'status', 'starts_after', 'starts_before', 'updated_since']);
  const limit = parseLimit(query.limit);
  const params = [organizationId];
  const conditions = ['e.organization_id = $1', 'e.deleted_at IS NULL'];
  const add = (sql, value) => { params.push(value); conditions.push(sql.replace('?', `$${params.length}`)); };
  if (query.status !== undefined) { if (!EVENT_STATUSES.includes(query.status)) throw publicError('status no es válido.', 400, 'invalid_request'); add('e.status = ?', query.status); }
  const startsAfter = parseDate(query.starts_after, 'starts_after'); if (startsAfter) add('e.start_date >= ?', startsAfter);
  const startsBefore = parseDate(query.starts_before, 'starts_before'); if (startsBefore) add('e.start_date <= ?', startsBefore);
  const updatedSince = parseDate(query.updated_since, 'updated_since'); if (updatedSince) add('e.updated_at >= ?', updatedSince);
  const cursorFilters = { status: query.status ?? null, starts_after: query.starts_after ?? null, starts_before: query.starts_before ?? null, updated_since: query.updated_since ?? null };
  const cursor = query.cursor ? decodeCursor(query.cursor, 'events', organizationId, cursorFilters) : null;
  if (cursor) { params.push(cursor.createdAt, cursor.id); conditions.push(`(e.created_at, e.id) < ($${params.length - 1}, $${params.length})`); }
  const result = await client.query(`SELECT e.id, e.name, e.status, e.start_date, e.end_date, e.created_at, e.updated_at, COUNT(r.id)::int AS registration_count FROM events_base e LEFT JOIN registrations_base r ON r.event_id = e.id AND r.organization_id = e.organization_id AND r.deleted_at IS NULL WHERE ${conditions.join(' AND ')} GROUP BY e.id ORDER BY e.created_at DESC, e.id DESC LIMIT $${params.length + 1}`, [...params, limit + 1]);
  return page(result.rows.map(eventDto), limit, 'events', organizationId, cursorFilters);
});

const getEvent = async ({ organizationId, eventId }) => db.withTenantTransaction(organizationId, async (client) => {
  assertUuid(eventId, 'eventId');
  const result = await client.query(`SELECT e.id, e.name, e.status, e.start_date, e.end_date, e.created_at, e.updated_at, COUNT(r.id)::int AS registration_count FROM events_base e LEFT JOIN registrations_base r ON r.event_id = e.id AND r.organization_id = e.organization_id AND r.deleted_at IS NULL WHERE e.id = $1 AND e.organization_id = $2 AND e.deleted_at IS NULL GROUP BY e.id LIMIT 1`, [eventId, organizationId]);
  if (!result.rows[0]) throw publicError('Recurso no encontrado.', 404, 'resource_not_found');
  return eventDto(result.rows[0]);
});

const listRegistrations = async ({ organizationId, query = {} }) => db.withTenantTransaction(organizationId, async (client) => {
  assertAllowedQuery(query, ['limit', 'cursor', 'event_id']);
  const limit = parseLimit(query.limit); const params = [organizationId]; const conditions = ['r.organization_id = $1', 'r.deleted_at IS NULL'];
  const add = (sql, value) => { params.push(value); conditions.push(sql.replace('?', `$${params.length}`)); };
  if (query.event_id !== undefined) { assertUuid(query.event_id, 'event_id'); add('r.event_id = ?', query.event_id); }
  const cursorFilters = { event_id: query.event_id ?? null };
  const cursor = query.cursor ? decodeCursor(query.cursor, 'registrations', organizationId, cursorFilters) : null;
  if (cursor) { params.push(cursor.createdAt, cursor.id); conditions.push(`(r.created_at, r.id) < ($${params.length - 1}, $${params.length})`); }
  const result = await client.query(`SELECT r.id, r.event_id, r.payment_status AS status, r.ticket_type, r.payment_status, r.created_at, r.approved_at, r.checked_in_at FROM registrations_base r WHERE ${conditions.join(' AND ')} ORDER BY r.created_at DESC, r.id DESC LIMIT $${params.length + 1}`, [...params, limit + 1]);
  return page(result.rows.map(registrationDto), limit, 'registrations', organizationId, cursorFilters);
});

const getRegistration = async ({ organizationId, registrationId }) => db.withTenantTransaction(organizationId, async (client) => {
  assertUuid(registrationId, 'registrationId');
  const result = await client.query('SELECT id, event_id, payment_status AS status, ticket_type, payment_status, created_at, approved_at, checked_in_at FROM registrations_base WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1', [registrationId, organizationId]);
  if (!result.rows[0]) throw publicError('Recurso no encontrado.', 404, 'resource_not_found');
  return registrationDto(result.rows[0]);
});

const listCheckins = async ({ organizationId, query = {} }) => db.withTenantTransaction(organizationId, async (client) => {
  assertAllowedQuery(query, ['limit', 'cursor', 'event_id', 'registration_id', 'from', 'to']);
  const limit = parseLimit(query.limit); const params = [organizationId]; const conditions = ['s.organization_id = $1'];
  const add = (sql, value) => { params.push(value); conditions.push(sql.replace('?', `$${params.length}`)); };
  if (query.event_id !== undefined) { assertUuid(query.event_id, 'event_id'); add('s.event_id = ?', query.event_id); }
  if (query.registration_id !== undefined) { assertUuid(query.registration_id, 'registration_id'); add('s.registration_id = ?', query.registration_id); }
  const from = parseDate(query.from, 'from'); if (from) add('s.scanned_at >= ?', from);
  const to = parseDate(query.to, 'to'); if (to) add('s.scanned_at <= ?', to);
  const cursorFilters = { event_id: query.event_id ?? null, registration_id: query.registration_id ?? null, from: query.from ?? null, to: query.to ?? null };
  const cursor = query.cursor ? decodeCursor(query.cursor, 'checkins', organizationId, cursorFilters) : null;
  if (cursor) { params.push(cursor.createdAt, cursor.id); conditions.push(`(s.scanned_at, s.id) < ($${params.length - 1}, $${params.length})`); }
  const result = await client.query(`SELECT s.id, s.event_id, s.registration_id, s.scanned_at, s.scanned_at AS created_at FROM scans s WHERE ${conditions.join(' AND ')} ORDER BY s.scanned_at DESC, s.id DESC LIMIT $${params.length + 1}`, [...params, limit + 1]);
  return page(result.rows.map(checkinDto), limit, 'checkins', organizationId, cursorFilters);
});

const getReportSummary = async ({ organizationId, eventId }) => db.withTenantTransaction(organizationId, async (client) => {
  assertUuid(eventId, 'event_id');
  const result = await client.query(`SELECT e.id AS event_id, COUNT(DISTINCT r.id)::int AS registrations_total, COUNT(DISTINCT s.id)::int AS attendance_total, COUNT(DISTINCT i.id)::int AS incident_count FROM events_base e LEFT JOIN registrations_base r ON r.event_id = e.id AND r.organization_id = e.organization_id AND r.deleted_at IS NULL LEFT JOIN scans s ON s.event_id = e.id AND s.organization_id = e.organization_id LEFT JOIN incidents i ON i.event_id = e.id AND i.organization_id = e.organization_id WHERE e.id = $1 AND e.organization_id = $2 AND e.deleted_at IS NULL GROUP BY e.id`, [eventId, organizationId]);
  if (!result.rows[0]) throw publicError('Recurso no encontrado.', 404, 'resource_not_found');
  const row = result.rows[0];
  return { eventId: row.event_id, registrationsTotal: Number(row.registrations_total), attendanceTotal: Number(row.attendance_total), checkinRate: Number(row.registrations_total) ? Number((Number(row.attendance_total) / Number(row.registrations_total)).toFixed(4)) : 0, incidentCount: Number(row.incident_count) };
});

const listIncidents = async ({ organizationId, query = {} }) => db.withTenantTransaction(organizationId, async (client) => {
  assertAllowedQuery(query, ['limit', 'cursor', 'event_id', 'severity', 'status', 'created_after', 'created_before']);
  const limit = parseLimit(query.limit); const params = [organizationId]; const conditions = ['i.organization_id = $1'];
  const add = (sql, value) => { params.push(value); conditions.push(sql.replace('?', `$${params.length}`)); };
  if (query.event_id !== undefined) { assertUuid(query.event_id, 'event_id'); add('i.event_id = ?', query.event_id); }
  if (query.severity !== undefined) { if (!INCIDENT_SEVERITIES.includes(query.severity)) throw publicError('severity no es válido.', 400, 'invalid_request'); add('i.severity = ?', query.severity); }
  if (query.status !== undefined) { if (!INCIDENT_STATUSES.includes(query.status)) throw publicError('status no es válido.', 400, 'invalid_request'); add('i.status = ?', query.status); }
  const after = parseDate(query.created_after, 'created_after'); if (after) add('i.created_at >= ?', after);
  const before = parseDate(query.created_before, 'created_before'); if (before) add('i.created_at <= ?', before);
  const cursorFilters = { event_id: query.event_id ?? null, severity: query.severity ?? null, status: query.status ?? null, created_after: query.created_after ?? null, created_before: query.created_before ?? null };
  const cursor = query.cursor ? decodeCursor(query.cursor, 'incidents', organizationId, cursorFilters) : null;
  if (cursor) { params.push(cursor.createdAt, cursor.id); conditions.push(`(i.created_at, i.id) < ($${params.length - 1}, $${params.length})`); }
  const result = await client.query(`SELECT i.id, i.event_id, i.type, i.severity, i.status, i.title, i.occurred_at, i.resolved_at, i.created_at FROM incidents i WHERE ${conditions.join(' AND ')} ORDER BY i.created_at DESC, i.id DESC LIMIT $${params.length + 1}`, [...params, limit + 1]);
  return page(result.rows.map(incidentDto), limit, 'incidents', organizationId, cursorFilters);
});

const getIncident = async ({ organizationId, incidentId }) => db.withTenantTransaction(organizationId, async (client) => {
  assertUuid(incidentId, 'incidentId');
  const result = await client.query('SELECT id, event_id, type, severity, status, title, occurred_at, resolved_at FROM incidents WHERE id = $1 AND organization_id = $2 LIMIT 1', [incidentId, organizationId]);
  if (!result.rows[0]) throw publicError('Recurso no encontrado.', 404, 'resource_not_found');
  return incidentDto(result.rows[0]);
});

module.exports = { listEvents, getEvent, listRegistrations, getRegistration, listCheckins, getReportSummary, listIncidents, getIncident, eventDto, registrationDto, checkinDto, incidentDto, encodeCursor, decodeCursor, parseLimit, assertAllowedQuery };
