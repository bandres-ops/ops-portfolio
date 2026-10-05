const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

const STATUSES = Object.freeze(['OPEN', 'ACKNOWLEDGED', 'RESOLVED']);
const SEVERITIES = Object.freeze(['INFO', 'WARNING', 'CRITICAL']);
const SOURCE_TYPES = Object.freeze(['incident', 'automation_capacity', 'automation_operations', 'automation_payments', 'gps', 'capacity', 'checkpoint', 'system', 'vehicle']);
const STATUS_RANK = Object.freeze({ OPEN: 0, ACKNOWLEDGED: 1, RESOLVED: 2 });
const SEVERITY_RANK = Object.freeze({ CRITICAL: 0, WARNING: 1, INFO: 2 });

const assertEnum = (value, allowed, code, label) => {
  if (!allowed.includes(value)) throw new AppError(`${label} no válido.`, 400, code);
};

const normalizeSource = (sourceType) => {
  if (sourceType === 'automation_operations') return 'gps';
  if (sourceType === 'automation_capacity') return 'capacity';
  if (sourceType === 'automation_payments') return 'automation';
  return sourceType || 'system';
};

const encodeCursor = (row) => Buffer.from(JSON.stringify({ priority: Number(row.priority_rank), createdAt: row.created_at, id: row.id }), 'utf8').toString('base64url');
const decodeCursor = (value) => {
  if (!value) return null;
  try {
    const parsed = JSON.parse(Buffer.from(String(value), 'base64url').toString('utf8'));
    if (!Number.isInteger(Number(parsed.priority)) || !parsed.createdAt || !/^[0-9a-f-]{36}$/i.test(String(parsed.id))) throw new Error('invalid');
    const date = new Date(parsed.createdAt);
    if (Number.isNaN(date.getTime())) throw new Error('invalid');
    return { priority: Number(parsed.priority), createdAt: date.toISOString(), id: parsed.id };
  } catch {
    throw new AppError('El cursor de alertas no es válido.', 400, 'INVALID_ALERT_CURSOR');
  }
};

const prioritySql = `(CASE ia.status WHEN 'OPEN' THEN 0 WHEN 'ACKNOWLEDGED' THEN 1 ELSE 2 END * 3 + CASE ia.severity WHEN 'CRITICAL' THEN 0 WHEN 'WARNING' THEN 1 ELSE 2 END)`;

const alertSelect = `
  SELECT ia.id, ia.organization_id, ia.event_id, ia.source_type, ia.source_id,
         ia.audience, ia.severity, ia.title, ia.message, ia.status, ia.created_at,
         ia.acknowledged_at, ia.acknowledged_by, ia.resolved_at, ia.resolved_by,
         ia.assigned_staff_id, ia.resolution_note, ${prioritySql} AS priority_rank,
         assigned.full_name AS assigned_staff_name,
         ack_user.full_name AS acknowledged_by_name,
         resolve_user.full_name AS resolved_by_name,
         i.id AS incident_id, i.title AS incident_title, i.type AS incident_type,
         i.latitude AS incident_latitude, i.longitude AS incident_longitude,
         ae.trigger_type AS automation_trigger_type, ae.trigger_reference
         ,v.name AS vehicle_name, v.type AS vehicle_type, v.identifier AS vehicle_identifier,
         v.route_id AS vehicle_route_id, r.name AS vehicle_route_name,
         ia.metadata AS alert_metadata
    FROM internal_alerts ia
    LEFT JOIN staff assigned ON assigned.id = ia.assigned_staff_id AND assigned.organization_id = ia.organization_id
    LEFT JOIN users ack_user ON ack_user.id = ia.acknowledged_by AND ack_user.organization_id = ia.organization_id
    LEFT JOIN users resolve_user ON resolve_user.id = ia.resolved_by AND resolve_user.organization_id = ia.organization_id
    LEFT JOIN incidents i ON ia.source_type = 'incident' AND i.id::text = ia.source_id AND i.organization_id = ia.organization_id AND i.event_id = ia.event_id
    LEFT JOIN automation_executions ae ON ae.id::text = ia.source_id AND ae.organization_id = ia.organization_id AND ae.event_id = ia.event_id
    LEFT JOIN vehicles v ON ia.source_type = 'vehicle' AND v.id::text = ia.source_id AND v.organization_id = ia.organization_id AND v.event_id = ia.event_id
    LEFT JOIN routes r ON r.id = v.route_id AND r.organization_id = v.organization_id AND r.event_id = v.event_id`;


const serializeAlert = (row) => {
  let triggerReference = {};
  try { triggerReference = JSON.parse(row.trigger_reference || '{}'); } catch { /* legacy/non-json references stay private */ }
  const sourceType = normalizeSource(row.source_type);
  const systemType = sourceType === 'system' ? String(row.source_id || '').split(':')[0] || null : null;
  let vehicleMetadata = {};
  if (sourceType === 'vehicle' && row.alert_metadata) {
    try { vehicleMetadata = typeof row.alert_metadata === 'object' ? row.alert_metadata : JSON.parse(row.alert_metadata); } catch { vehicleMetadata = {}; }
  }
  const entityRef = row.incident_id ? { type: 'incident', id: row.incident_id, title: row.incident_title }
    : row.vehicle_name ? { type: 'vehicle', id: row.source_id, name: row.vehicle_name, typeName: row.vehicle_type, identifier: row.vehicle_identifier, route: row.vehicle_route_id ? { id: row.vehicle_route_id, name: row.vehicle_route_name } : null } : null;
  const mapTarget = row.incident_id && row.incident_latitude != null
    ? { type: 'incident', id: row.incident_id, latitude: Number(row.incident_latitude), longitude: Number(row.incident_longitude) }
    : null;
  return {
    id: row.id,
    eventId: row.event_id,
    severity: row.severity,
    status: row.status,
    title: row.title,
    message: row.message,
    sourceType,
    sourceId: row.source_id,
    systemType,
    occurredAt: row.created_at,
    createdAt: row.created_at,
    acknowledgedAt: row.acknowledged_at,
    acknowledgedBy: row.acknowledged_by ? { id: row.acknowledged_by, name: row.acknowledged_by_name || 'Usuario' } : null,
    resolvedAt: row.resolved_at,
    resolvedBy: row.resolved_by ? { id: row.resolved_by, name: row.resolved_by_name || 'Usuario' } : null,
    assignedTo: row.assigned_staff_id ? { id: row.assigned_staff_id, name: row.assigned_staff_name || 'Staff' } : null,
    resolutionNote: row.resolution_note || null,
    entityRef,
    mapTarget,
    subjectStaffId: sourceType === 'gps' ? triggerReference.staffId || null : null,
    triggerType: row.automation_trigger_type || null,
    vehicle: row.vehicle_name ? { id: row.source_id, name: row.vehicle_name, type: row.vehicle_type, identifier: row.vehicle_identifier, route: row.vehicle_route_id ? { id: row.vehicle_route_id, name: row.vehicle_route_name } : null } : null,
    vehicleOffline: row.vehicle_name && vehicleMetadata.ruleType === 'VEHICLE_OFFLINE' ? { offlineSince: vehicleMetadata.offlineSince || null, thresholdMinutes: Number(vehicleMetadata.thresholdMinutes || 0) || null, occurrenceId: vehicleMetadata.occurrenceId || null } : null,
    vehicleStopped: row.vehicle_name && vehicleMetadata.ruleType === 'VEHICLE_STOPPED' ? { stopId: vehicleMetadata.stopId || null, startedAt: vehicleMetadata.startedAt || null, thresholdMinutes: Number(vehicleMetadata.thresholdMinutes || 0) || null } : null,
    vehicleDeviation: row.vehicle_name && vehicleMetadata.ruleType === 'ROUTE_DEVIATION' ? { routeId: vehicleMetadata.routeId || null, deviationOccurrenceId: vehicleMetadata.deviationOccurrenceId || null, deviatedSince: vehicleMetadata.deviatedSince || null, configuredDistanceMeters: Number(vehicleMetadata.configuredDistanceMeters || 0) || null, durationSeconds: Number(vehicleMetadata.durationSeconds || 0) || null, maxDistanceMeters: Number(vehicleMetadata.maxDistanceMeters || 0) || null } : null,
    vehicleCheckpoint: row.vehicle_name && vehicleMetadata.ruleType === 'VEHICLE_CHECKPOINT_REACHED' ? { routeId: vehicleMetadata.routeId || null, checkpointId: vehicleMetadata.checkpointId || null, checkpointName: vehicleMetadata.checkpointName || null, occurrenceId: vehicleMetadata.occurrenceId || null } : null,
    vehicleDestination: row.vehicle_name && vehicleMetadata.ruleType === 'VEHICLE_DESTINATION_REACHED' ? { routeId: vehicleMetadata.routeId || null, checkpointId: vehicleMetadata.checkpointId || null, checkpointName: vehicleMetadata.checkpointName || null, occurrenceId: vehicleMetadata.occurrenceId || null } : null,
  };
};

const getAlertRow = async (client, organizationId, eventId, alertId, forUpdate = false) => {
  const result = await client.query(`${alertSelect}
   WHERE ia.id = $1 AND ia.organization_id = $2 AND ia.event_id = $3
   ${forUpdate ? 'FOR UPDATE OF ia' : ''}
   LIMIT 1`, [alertId, organizationId, eventId]);
  return result.rows[0] || null;
};

const writeAlertEvent = async (client, { organizationId, eventId, alertId, type, actorId, metadata = {} }) => {
  await client.query(`
    INSERT INTO operational_events
      (organization_id, event_id, type, source_entity_id, occurrence_key, occurred_at, metadata)
    VALUES ($1, $2, $3, $4, $5, NOW(), $6::jsonb)
    ON CONFLICT (organization_id, occurrence_key) DO NOTHING`, [organizationId, eventId, type, alertId, `alert:${alertId}:${type}`, JSON.stringify({ alertId, ...metadata, actorId })]);
};

const listAlerts = async ({ organizationId, eventId, filters = {} }) => {
  const limit = Math.min(Math.max(Number(filters.limit) || 25, 1), 100);
  const cursor = decodeCursor(filters.cursor);
  return db.withTenantTransaction(organizationId, async (client) => {
    const params = [organizationId, eventId];
    const conditions = ['ia.organization_id = $1', 'ia.event_id = $2'];
    const add = (sql, value) => { params.push(value); conditions.push(sql.replace('?', `$${params.length}`)); };
    if (filters.status) { const value = String(filters.status).toUpperCase(); assertEnum(value, STATUSES, 'INVALID_ALERT_STATUS', 'Estado'); add('ia.status = ?', value); }
    if (filters.severity) { const value = String(filters.severity).toUpperCase(); assertEnum(value, SEVERITIES, 'INVALID_ALERT_SEVERITY', 'Severidad'); add('ia.severity = ?', value); }
    if (filters.sourceType) {
      const value = String(filters.sourceType).toLowerCase();
      assertEnum(value, SOURCE_TYPES, 'INVALID_ALERT_SOURCE', 'Origen');
      const rawSources = value === 'gps' ? ['gps', 'automation_operations'] : value === 'capacity' ? ['capacity', 'automation_capacity'] : value === 'automation' ? ['automation', 'automation_payments', 'automation_operations', 'automation_capacity'] : [value];
      conditions.push(`ia.source_type = ANY($${params.length + 1}::text[])`);
      params.push(rawSources);
    }
    if (filters.excludeSourceType) {
      const value = String(filters.excludeSourceType).toLowerCase();
      assertEnum(value, SOURCE_TYPES, 'INVALID_ALERT_SOURCE', 'Origen');
      add('ia.source_type <> ?', value);
    }
    if (cursor) {
      conditions.push(`(${prioritySql} > $${params.length + 1} OR (${prioritySql} = $${params.length + 1} AND (ia.created_at < $${params.length + 2}::timestamptz OR (ia.created_at = $${params.length + 2}::timestamptz AND ia.id < $${params.length + 3}::uuid))))`);
      params.push(cursor.priority, cursor.createdAt, cursor.id);
    }
    const result = await client.query(`${alertSelect}
      WHERE ${conditions.join(' AND ')}
      ORDER BY ${prioritySql} ASC, ia.created_at DESC, ia.id DESC
      LIMIT $${params.length + 1}`, [...params, limit + 1]);
    const hasMore = result.rows.length > limit;
    const rows = hasMore ? result.rows.slice(0, limit) : result.rows;
    return { items: rows.map(serializeAlert), nextCursor: hasMore ? encodeCursor(rows[rows.length - 1]) : null, hasMore };
  });
};

const getAlert = async ({ organizationId, eventId, alertId }) => db.withTenantTransaction(organizationId, async (client) => {
  const row = await getAlertRow(client, organizationId, eventId, alertId);
  if (!row) throw new AppError('Alerta no encontrada.', 404, 'NOT_FOUND');
  return { alert: serializeAlert(row) };
});

const updateAlert = async ({ organizationId, eventId, alertId, actorId, input }) => db.withTenantTransaction(organizationId, async (client) => {
  const current = await getAlertRow(client, organizationId, eventId, alertId, true);
  if (!current) throw new AppError('Alerta no encontrada.', 404, 'NOT_FOUND');
  if (input.command === 'ACKNOWLEDGE') {
    if (current.status === 'RESOLVED') throw new AppError('Una alerta resuelta no puede reconocerse.', 409, 'INVALID_ALERT_TRANSITION');
    if (current.status === 'ACKNOWLEDGED') return serializeAlert(current);
    await client.query(`UPDATE internal_alerts SET status = 'ACKNOWLEDGED', acknowledged_at = COALESCE(acknowledged_at, NOW()), acknowledged_by = COALESCE(acknowledged_by, $1), updated_at = NOW() WHERE id = $2 AND organization_id = $3 AND event_id = $4`, [actorId, alertId, organizationId, eventId]);
    await writeAlertEvent(client, { organizationId, eventId, alertId, type: 'ALERT_ACKNOWLEDGED', actorId, metadata: { alertTitle: current.title } });
  } else if (input.command === 'RESOLVE') {
    if (current.status === 'RESOLVED') return serializeAlert(current);
    const note = input.resolutionNote == null ? null : String(input.resolutionNote).trim().slice(0, 1000);
    await client.query(`UPDATE internal_alerts SET status = 'RESOLVED', resolved_at = COALESCE(resolved_at, NOW()), resolved_by = COALESCE(resolved_by, $1), resolution_note = COALESCE($2, resolution_note), updated_at = NOW() WHERE id = $3 AND organization_id = $4 AND event_id = $5`, [actorId, note, alertId, organizationId, eventId]);
    await writeAlertEvent(client, { organizationId, eventId, alertId, type: 'ALERT_RESOLVED', actorId, metadata: { alertTitle: current.title, resolutionNote: note } });
  } else if (input.command === 'ASSIGN') {
    if (current.status === 'RESOLVED') throw new AppError('Una alerta resuelta es de solo lectura.', 409, 'ALERT_CLOSED');
    if (input.assignedStaffId) {
      const staff = await client.query(`SELECT id FROM staff WHERE id = $1 AND organization_id = $2 AND event_id = $3 AND status = 'active' LIMIT 1`, [input.assignedStaffId, organizationId, eventId]);
      if (!staff.rows[0]) throw new AppError('El staff asignado no pertenece al evento o no está activo.', 400, 'STAFF_NOT_ELIGIBLE');
    }
    if (String(input.assignedStaffId || '') === String(current.assigned_staff_id || '')) return serializeAlert(current);
    await client.query(`UPDATE internal_alerts SET assigned_staff_id = $1, updated_at = NOW() WHERE id = $2 AND organization_id = $3 AND event_id = $4`, [input.assignedStaffId || null, alertId, organizationId, eventId]);
    await writeAlertEvent(client, { organizationId, eventId, alertId, type: 'ALERT_ASSIGNED', actorId, metadata: { alertTitle: current.title, assignedStaffId: input.assignedStaffId || null } });
  } else {
    throw new AppError('Comando de alerta no soportado.', 400, 'INVALID_ALERT_COMMAND');
  }
  return serializeAlert(await getAlertRow(client, organizationId, eventId, alertId));
});

module.exports = { STATUSES, SEVERITIES, SOURCE_TYPES, encodeCursor, decodeCursor, serializeAlert, listAlerts, getAlert, updateAlert };
