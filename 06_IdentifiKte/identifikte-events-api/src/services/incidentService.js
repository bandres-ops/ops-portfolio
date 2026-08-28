const crypto = require('crypto');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { hasPermission } = require('../middleware/auth');
const { createIncidentAssignmentNotification } = require('./internalNotificationService');

const INCIDENT_TYPES = Object.freeze(['MEDICAL', 'SECURITY', 'LOGISTICS', 'LOST_PERSON', 'VEHICLE', 'INFRASTRUCTURE', 'OTHER']);
const INCIDENT_SEVERITIES = Object.freeze(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
const INCIDENT_STATUSES = Object.freeze(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CANCELLED']);
const VALID_TRANSITIONS = Object.freeze({
  OPEN: ['IN_PROGRESS', 'RESOLVED', 'CANCELLED'],
  IN_PROGRESS: ['RESOLVED', 'CANCELLED'],
  RESOLVED: [],
  CANCELLED: [],
});

const INCIDENT_PERMISSIONS = Object.freeze({
  VIEW: 'incident.view',
  CREATE: 'incident.create',
  UPDATE_OWN: 'incident.update_own',
  CHANGE_SEVERITY: 'incident.change_severity',
  ASSIGN: 'incident.assign',
  RESOLVE: 'incident.resolve',
});

const assertPermission = (permissions, permission) => {
  if (permissions && !hasPermission(permissions, permission)) {
    throw new AppError('No tenes permisos para esta accion.', 403, 'FORBIDDEN');
  }
};

const assertVisibleToStaff = (incident, { actorScope, actorId, actorStaffId }) => {
  if (actorScope === 'staff' && incident.created_by !== actorId && incident.assigned_staff_id !== actorStaffId) {
    throw new AppError('Incidente no encontrado.', 404, 'NOT_FOUND');
  }
};

const assertEnum = (value, allowed, code, label) => {
  if (!allowed.includes(value)) throw new AppError(`${label} no válido.`, 400, code);
};

const cleanText = (value, max, label, required = false) => {
  const text = String(value ?? '').trim();
  if (required && !text) throw new AppError(`${label} es obligatorio.`, 400, 'VALIDATION_ERROR');
  if (text.length > max) throw new AppError(`${label} supera el límite permitido.`, 400, 'VALIDATION_ERROR');
  return text;
};

const normalizeCoordinates = (input) => {
  const hasLat = input.latitude !== undefined && input.latitude !== null && input.latitude !== '';
  const hasLng = input.longitude !== undefined && input.longitude !== null && input.longitude !== '';
  if (hasLat !== hasLng) throw new AppError('La ubicación debe incluir latitud y longitud.', 400, 'INVALID_COORDINATES');
  if (!hasLat) return { latitude: null, longitude: null };
  const latitude = Number(input.latitude);
  const longitude = Number(input.longitude);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new AppError('La ubicación no es válida.', 400, 'INVALID_COORDINATES');
  }
  return { latitude, longitude };
};

const getIncidentRow = async (client, organizationId, eventId, incidentId, forUpdate = false) => {
  const result = await client.query(`
    SELECT i.*, s.full_name AS assigned_staff_name, u.full_name AS created_by_name
      FROM incidents i
      LEFT JOIN staff s ON s.id = i.assigned_staff_id AND s.organization_id = i.organization_id
      LEFT JOIN users u ON u.id = i.created_by AND u.organization_id = i.organization_id
     WHERE i.id = $1 AND i.organization_id = $2 AND i.event_id = $3
     ${forUpdate ? 'FOR UPDATE' : ''}
     LIMIT 1`, [incidentId, organizationId, eventId]);
  return result.rows[0] || null;
};

const assertEvent = async (client, organizationId, eventId) => {
  const result = await client.query(`
    SELECT id, name, status, start_date, end_date
      FROM events_base
     WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
     LIMIT 1`, [eventId, organizationId]);
  if (!result.rows[0]) throw new AppError('Evento no encontrado.', 404, 'NOT_FOUND');
  return result.rows[0];
};

const assertAssignedStaff = async (client, organizationId, eventId, staffId) => {
  if (staffId === null || staffId === undefined || staffId === '') return null;
  const result = await client.query(`
    SELECT id, full_name
      FROM staff
     WHERE id = $1 AND organization_id = $2 AND event_id = $3 AND status = 'active'
     LIMIT 1`, [staffId, organizationId, eventId]);
  if (!result.rows[0]) throw new AppError('El staff seleccionado no pertenece al evento o no está activo.', 400, 'STAFF_NOT_ELIGIBLE');
  return result.rows[0];
};

const writeOperationalEvent = async (client, { organizationId, eventId, incidentId, type, actorId, metadata }) => {
  await client.query(`
    INSERT INTO operational_events
      (organization_id, event_id, type, source_entity_id, occurrence_key, occurred_at, metadata)
    VALUES ($1, $2, $3, $4, $5, NOW(), $6::jsonb)
    ON CONFLICT (organization_id, occurrence_key) DO NOTHING`, [
    organizationId, eventId, type, incidentId, `incident:${incidentId}:${type}:${crypto.randomUUID()}`, JSON.stringify({ incidentId, ...metadata, actorId }),
  ]);
};

const alertSeverityFor = (severity) => ({ LOW: 'INFO', MEDIUM: 'WARNING', HIGH: 'WARNING', CRITICAL: 'CRITICAL' }[severity] || 'WARNING');

const createIncidentAlert = async (client, { organizationId, eventId, incident }) => {
  await client.query(`
    INSERT INTO internal_alerts
      (organization_id, event_id, idempotency_key, source_type, source_id, audience, severity, title, message)
    VALUES ($1, $2, $3, 'incident', $4, 'admins', $5, $6, $7)
    ON CONFLICT (organization_id, idempotency_key) DO NOTHING`, [
    organizationId, eventId, `incident:${incident.id}:created`, incident.id, alertSeverityFor(incident.severity),
    `Incidente ${incident.severity === 'CRITICAL' ? 'crítico' : 'operativo'}: ${incident.title}`,
    `${incident.type} · ${incident.description || 'Requiere revisión operativa.'}`,
  ]);
};

const createIncident = async ({ organizationId, eventId, actorId, permissions, idempotencyKey, input, automationContext = null }) => db.withTenantTransaction(organizationId, async (client) => {
  assertPermission(permissions, INCIDENT_PERMISSIONS.CREATE);
  await assertEvent(client, organizationId, eventId);
  const normalizedIdempotencyKey = String(idempotencyKey || '').trim().slice(0, 255) || null;
  if (normalizedIdempotencyKey) {
    const existing = await client.query('SELECT id FROM incidents WHERE organization_id = $1 AND event_id = $2 AND idempotency_key = $3 LIMIT 1', [organizationId, eventId, normalizedIdempotencyKey]);
    if (existing.rows[0]) return getIncidentRow(client, organizationId, eventId, existing.rows[0].id);
  }
  const type = String(input.type || '').toUpperCase();
  const severity = String(input.severity || 'MEDIUM').toUpperCase();
  assertEnum(type, INCIDENT_TYPES, 'INVALID_INCIDENT_TYPE', 'Tipo de incidente');
  assertEnum(severity, INCIDENT_SEVERITIES, 'INVALID_INCIDENT_SEVERITY', 'Severidad');
  const title = cleanText(input.title, 120, 'El título', true);
  const description = cleanText(input.description, 2000, 'La descripción');
  const { latitude, longitude } = normalizeCoordinates(input);
  if (input.assignedStaffId) assertPermission(permissions, INCIDENT_PERMISSIONS.ASSIGN);
  await assertAssignedStaff(client, organizationId, eventId, input.assignedStaffId);

  const inserted = await client.query(`
    INSERT INTO incidents
      (organization_id, event_id, type, severity, title, description, idempotency_key, latitude, longitude, assigned_staff_id, created_by)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    RETURNING id`, [organizationId, eventId, type, severity, title, description, normalizedIdempotencyKey, latitude, longitude, input.assignedStaffId || null, actorId]);
  const incidentId = inserted.rows[0].id;
  await writeOperationalEvent(client, { organizationId, eventId, incidentId, type: 'INCIDENT_CREATED', actorId, metadata: { incidentType: type, severity, ...(automationContext ? { origin: automationContext.origin, automationExecutionId: automationContext.automationExecutionId, actionId: automationContext.actionId, correlationId: automationContext.correlationId, causationId: automationContext.causationId, rootOccurrenceId: automationContext.rootOccurrenceId, automationDepth: automationContext.automationDepth } : {}) } });
  if (input.assignedStaffId) await writeOperationalEvent(client, { organizationId, eventId, incidentId, type: 'INCIDENT_ASSIGNED', actorId, metadata: { assignedStaffId: input.assignedStaffId } });
  if (input.assignedStaffId) await client.query('UPDATE incidents SET assignment_version = 1 WHERE id = $1 AND organization_id = $2 AND event_id = $3', [incidentId, organizationId, eventId]);
  const incident = await getIncidentRow(client, organizationId, eventId, incidentId);
  await createIncidentAlert(client, { organizationId, eventId, incident });
  const assignmentNotification = await createIncidentAssignmentNotification(client, { organizationId, eventId, incident });
  return { ...incident, assignmentNotification };
});

const listIncidents = async ({ organizationId, eventId, actorScope, actorId, actorStaffId, permissions, filters = {} }) => db.withTenantTransaction(organizationId, async (client) => {
  assertPermission(permissions, INCIDENT_PERMISSIONS.VIEW);
  const page = Math.max(Number(filters.page) || 1, 1);
  const limit = Math.min(Math.max(Number(filters.limit) || 25, 1), 100);
  const params = [organizationId, eventId];
  const conditions = ['i.organization_id = $1', 'i.event_id = $2'];
  const add = (condition, value) => { params.push(value); conditions.push(condition.replace('?', `$${params.length}`)); };
  if (actorScope === 'staff') {
    params.push(actorId, actorStaffId || null);
    conditions.push(`(i.created_by = $${params.length - 1} OR i.assigned_staff_id = $${params.length})`);
  }
  if (filters.status) { assertEnum(String(filters.status).toUpperCase(), INCIDENT_STATUSES, 'INVALID_INCIDENT_STATUS', 'Estado'); add('i.status = ?', String(filters.status).toUpperCase()); }
  if (filters.severity) { assertEnum(String(filters.severity).toUpperCase(), INCIDENT_SEVERITIES, 'INVALID_INCIDENT_SEVERITY', 'Severidad'); add('i.severity = ?', String(filters.severity).toUpperCase()); }
  if (filters.type) { assertEnum(String(filters.type).toUpperCase(), INCIDENT_TYPES, 'INVALID_INCIDENT_TYPE', 'Tipo de incidente'); add('i.type = ?', String(filters.type).toUpperCase()); }
  if (filters.assignedStaffId) add('i.assigned_staff_id = ?', filters.assignedStaffId);
  if (filters.search) add('i.title ILIKE ?', `%${String(filters.search).trim().slice(0, 120)}%`);
  const where = conditions.join(' AND ');
  const count = await client.query(`SELECT COUNT(*)::int AS total FROM incidents i WHERE ${where}`, params);
  const offset = (page - 1) * limit;
  const result = await client.query(`
    SELECT i.*, s.full_name AS assigned_staff_name, u.full_name AS created_by_name
      FROM incidents i
      LEFT JOIN staff s ON s.id = i.assigned_staff_id AND s.organization_id = i.organization_id
      LEFT JOIN users u ON u.id = i.created_by AND u.organization_id = i.organization_id
     WHERE ${where}
     ORDER BY CASE WHEN i.status IN ('OPEN', 'IN_PROGRESS') THEN 0 ELSE 1 END,
              CASE i.severity WHEN 'CRITICAL' THEN 0 WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END,
              i.occurred_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, limit, offset]);
  return { items: result.rows, pagination: { page, limit, total: count.rows[0].total, pages: Math.ceil(count.rows[0].total / limit) } };
});

const getIncident = async ({ organizationId, eventId, incidentId, actorScope, actorId, actorStaffId, permissions }) => db.withTenantTransaction(organizationId, async (client) => {
  assertPermission(permissions, INCIDENT_PERMISSIONS.VIEW);
  const incident = await getIncidentRow(client, organizationId, eventId, incidentId);
  if (!incident) throw new AppError('Incidente no encontrado.', 404, 'NOT_FOUND');
  assertVisibleToStaff(incident, { actorScope, actorId, actorStaffId });
  const history = await client.query(`
    SELECT id, type, occurred_at, metadata
      FROM operational_events
     WHERE organization_id = $1 AND event_id = $2 AND source_entity_id = $3
     ORDER BY occurred_at ASC`, [organizationId, eventId, incidentId]);
  return { incident, history: history.rows };
});

const updateIncident = async ({ organizationId, eventId, incidentId, actorId, actorScope, actorStaffId, permissions, input }) => db.withTenantTransaction(organizationId, async (client) => {
  const current = await getIncidentRow(client, organizationId, eventId, incidentId, true);
  if (!current) throw new AppError('Incidente no encontrado.', 404, 'NOT_FOUND');
  assertVisibleToStaff(current, { actorScope, actorId, actorStaffId });
  const hasAssignment = Object.prototype.hasOwnProperty.call(input, 'assignedStaffId');
  const hasStatus = Object.prototype.hasOwnProperty.call(input, 'status');
  const hasSeverity = Object.prototype.hasOwnProperty.call(input, 'severity');
  const nextStatus = hasStatus ? String(input.status).toUpperCase() : current.status;
  const nextSeverity = hasSeverity ? String(input.severity).toUpperCase() : current.severity;
  if (hasAssignment) assertPermission(permissions, INCIDENT_PERMISSIONS.ASSIGN);
  if (hasSeverity) assertPermission(permissions, INCIDENT_PERMISSIONS.CHANGE_SEVERITY);
  if (hasStatus) {
    if (['RESOLVED', 'CANCELLED'].includes(nextStatus)) assertPermission(permissions, INCIDENT_PERMISSIONS.RESOLVE);
    else if (nextStatus === 'IN_PROGRESS') {
      assertPermission(permissions, INCIDENT_PERMISSIONS.UPDATE_OWN);
      if (permissions && current.created_by !== actorId) throw new AppError('Solo podes actualizar incidentes propios.', 403, 'FORBIDDEN');
    }
  }
  if (!INCIDENT_STATUSES.includes(nextStatus)) throw new AppError('Estado de incidente no válido.', 400, 'INVALID_INCIDENT_STATUS');
  if (hasSeverity) assertEnum(nextSeverity, INCIDENT_SEVERITIES, 'INVALID_INCIDENT_SEVERITY', 'Severidad');
  if (current.status !== nextStatus && !VALID_TRANSITIONS[current.status].includes(nextStatus)) throw new AppError('Transición de estado no permitida.', 409, 'INVALID_INCIDENT_TRANSITION');
  if (['RESOLVED', 'CANCELLED'].includes(current.status) && (hasAssignment || hasStatus || Object.keys(input).some((key) => ['type', 'severity', 'title', 'description', 'latitude', 'longitude'].includes(key)))) {
    throw new AppError('Un incidente cerrado es de solo lectura.', 409, 'INCIDENT_CLOSED');
  }

  let assignedStaffId = current.assigned_staff_id;
  if (hasAssignment) {
    await assertAssignedStaff(client, organizationId, eventId, input.assignedStaffId);
    assignedStaffId = input.assignedStaffId || null;
  }
  let resolutionNotes = current.resolution_notes;
  let cancelReason = current.cancel_reason;
  if (nextStatus === 'RESOLVED' && current.status !== 'RESOLVED') resolutionNotes = cleanText(input.resolutionNotes, 2000, 'La nota de resolución', true);
  if (nextStatus === 'CANCELLED' && current.status !== 'CANCELLED') cancelReason = cleanText(input.cancelReason, 500, 'El motivo de cancelación');

  const assignmentChanged = hasAssignment && assignedStaffId !== current.assigned_staff_id;
  await client.query(`
    UPDATE incidents
       SET assigned_staff_id = $1,
           assignment_version = CASE WHEN $9 THEN assignment_version + 1 ELSE assignment_version END,
           status = $2,
           severity = $5,
           resolved_at = CASE WHEN $2 = 'RESOLVED' THEN COALESCE(resolved_at, NOW()) ELSE resolved_at END,
           cancelled_at = CASE WHEN $2 = 'CANCELLED' THEN COALESCE(cancelled_at, NOW()) ELSE cancelled_at END,
           resolution_notes = $3,
           cancel_reason = $4,
           updated_at = NOW()
     WHERE id = $6 AND organization_id = $7 AND event_id = $8`, [assignedStaffId, nextStatus, resolutionNotes, cancelReason, nextSeverity, incidentId, organizationId, eventId, assignmentChanged]);
  if (assignmentChanged && assignedStaffId) await writeOperationalEvent(client, { organizationId, eventId, incidentId, type: 'INCIDENT_ASSIGNED', actorId, metadata: { assignedStaffId } });
  if (hasStatus && nextStatus !== current.status) {
    const eventType = nextStatus === 'RESOLVED'
      ? 'INCIDENT_RESOLVED'
      : nextStatus === 'CANCELLED'
        ? 'INCIDENT_CANCELLED'
        : 'INCIDENT_STATUS_CHANGED';
    await writeOperationalEvent(client, { organizationId, eventId, incidentId, type: eventType, actorId, metadata: { status: nextStatus } });
    if (nextStatus === 'RESOLVED') await client.query(`UPDATE internal_alerts SET status = 'RESOLVED', resolved_at = COALESCE(resolved_at, NOW()) WHERE organization_id = $1 AND event_id = $2 AND source_type = 'incident' AND source_id = $3 AND status IN ('OPEN', 'ACKNOWLEDGED')`, [organizationId, eventId, incidentId]);
  }
  if (hasSeverity && nextSeverity !== current.severity) await writeOperationalEvent(client, { organizationId, eventId, incidentId, type: 'INCIDENT_SEVERITY_CHANGED', actorId, metadata: { oldSeverity: current.severity, newSeverity: nextSeverity } });
  const incident = await getIncidentRow(client, organizationId, eventId, incidentId);
  const assignmentNotification = assignmentChanged && assignedStaffId
    ? await createIncidentAssignmentNotification(client, { organizationId, eventId, incident })
    : null;
  return { ...incident, assignmentNotification };
});

module.exports = { INCIDENT_TYPES, INCIDENT_SEVERITIES, INCIDENT_STATUSES, VALID_TRANSITIONS, INCIDENT_PERMISSIONS, createIncident, listIncidents, getIncident, updateIncident };
