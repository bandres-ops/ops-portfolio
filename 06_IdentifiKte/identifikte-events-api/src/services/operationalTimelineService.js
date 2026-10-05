const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const CATEGORY_TYPES = Object.freeze({
  CHECKPOINTS: ['CHECKPOINT_REACHED'],
  GPS: ['STAFF_GPS_LOST', 'STAFF_GPS_RESTORED'],
  PRESENCE: ['STAFF_ONLINE', 'STAFF_OFFLINE'],
  INCIDENTS: ['INCIDENT_CREATED', 'INCIDENT_ASSIGNED', 'INCIDENT_STATUS_CHANGED', 'INCIDENT_RESOLVED', 'INCIDENT_CANCELLED', 'INCIDENT_EVIDENCE_ADDED', 'INCIDENT_EVIDENCE_REMOVED'],
  ALERTS: ['ALERT_ACKNOWLEDGED', 'ALERT_ASSIGNED', 'ALERT_RESOLVED'],
  ROUTES: ['ROUTE_CREATED', 'ROUTE_UPDATED', 'ROUTE_ACTIVATED', 'ROUTE_COMPLETED', 'ROUTE_CANCELLED', 'ROUTE_CHECKPOINT_REACHED'],
  SYSTEM: ['SYSTEM_DEGRADED', 'SYSTEM_RECOVERED'],
  ROUTE_ASSIGNMENTS: ['ROUTE_STAFF_ASSIGNED', 'ROUTE_STAFF_UNASSIGNED'],
  VEHICLES: ['VEHICLE_CREATED', 'VEHICLE_UPDATED', 'VEHICLE_STATUS_CHANGED', 'VEHICLE_ROUTE_ASSIGNED', 'VEHICLE_ROUTE_UNASSIGNED', 'VEHICLE_TRACKER_ASSIGNED', 'VEHICLE_TRACKER_UNASSIGNED', 'VEHICLE_ONLINE', 'VEHICLE_OFFLINE', 'VEHICLE_STOPPED', 'VEHICLE_MOVING', 'VEHICLE_ROUTE_DEVIATED', 'VEHICLE_ROUTE_RECOVERED', 'VEHICLE_CHECKPOINT_REACHED', 'VEHICLE_DESTINATION_REACHED'],
});
const ALL_TYPES = new Set(Object.values(CATEGORY_TYPES).flat());

const encodeCursor = (row) => Buffer.from(JSON.stringify({ occurredAt: row.occurred_at, id: row.id }), 'utf8').toString('base64url');

const decodeCursor = (value) => {
  if (!value) return null;
  try {
    const parsed = JSON.parse(Buffer.from(String(value), 'base64url').toString('utf8'));
    if (!parsed?.occurredAt || !/^[0-9a-f-]{36}$/i.test(String(parsed.id))) throw new Error('invalid');
    const date = new Date(parsed.occurredAt);
    if (Number.isNaN(date.getTime())) throw new Error('invalid');
    return { occurredAt: date.toISOString(), id: parsed.id };
  } catch {
    throw new AppError('El cursor de timeline no es válido.', 400, 'INVALID_CURSOR');
  }
};

const categoryFor = (type) => {
  if (CATEGORY_TYPES.CHECKPOINTS.includes(type)) return 'CHECKPOINTS';
  if (CATEGORY_TYPES.GPS.includes(type)) return 'GPS';
  if (CATEGORY_TYPES.PRESENCE.includes(type)) return 'PRESENCE';
  if (CATEGORY_TYPES.INCIDENTS.includes(type)) return 'INCIDENTS';
  if (CATEGORY_TYPES.ALERTS.includes(type)) return 'ALERTS';
  if (CATEGORY_TYPES.ROUTES.includes(type)) return 'ROUTES';
  if (CATEGORY_TYPES.ROUTE_ASSIGNMENTS.includes(type)) return 'ROUTES';
  if (CATEGORY_TYPES.VEHICLES.includes(type)) return 'VEHICLES';
  return 'SYSTEM';
};

const parseMetadata = (value) => {
  if (!value) return {};
  if (typeof value === 'object') return value;
  try { return JSON.parse(value); } catch { return {}; }
};

const safeText = (value, fallback = null, max = 240) => {
  const text = String(value ?? '').trim();
  return text ? text.slice(0, max) : fallback;
};

const serializeOperationalEvent = (row) => {
  const metadata = parseMetadata(row.metadata);
  const type = String(row.type || 'SYSTEM_EVENT');
  const category = categoryFor(type);
  const staffName = safeText(row.staff_name, 'Staff no disponible');
  const checkpointName = safeText(metadata.checkpointName || row.checkpoint_name || row.checkpoint_id, 'checkpoint');
  const incidentTitle = safeText(row.incident_title || metadata.title, 'Incidente');
  const severity = safeText(row.incident_severity || metadata.severity);
  const alertTitle = safeText(row.alert_title || metadata.alertTitle, 'Alerta operativa');
  const routeName = safeText(row.route_name || metadata.routeName, 'Ruta operativa');
  let title = 'Actividad operativa';
  let message = null;
  let subject = null;
  let mapTarget = null;

  if (type === 'CHECKPOINT_REACHED') {
    title = 'Checkpoint cruzado';
    message = `${staffName} cruzó ${checkpointName}`;
    subject = { type: 'checkpoint', id: row.checkpoint_id, name: checkpointName };
    mapTarget = row.checkpoint_id ? { type: 'checkpoint', id: row.checkpoint_id } : null;
  } else if (type === 'STAFF_GPS_LOST') {
    title = `${staffName} perdió señal GPS`;
    message = metadata.lastLocationAt ? `Última señal: ${safeText(metadata.lastLocationAt, null, 64)}` : null;
    subject = { type: 'staff', id: row.actor_staff_id, name: staffName };
    mapTarget = row.actor_staff_id ? { type: 'staff', id: row.actor_staff_id } : null;
  } else if (type === 'STAFF_GPS_RESTORED') {
    title = `${staffName} recuperó señal GPS`;
    subject = { type: 'staff', id: row.actor_staff_id, name: staffName };
    mapTarget = row.actor_staff_id ? { type: 'staff', id: row.actor_staff_id } : null;
  } else if (type === 'STAFF_ONLINE' || type === 'STAFF_OFFLINE') {
    title = type === 'STAFF_ONLINE' ? `${staffName} inició actividad operativa` : `${staffName} dejó de reportar actividad`;
    subject = { type: 'staff', id: row.actor_staff_id, name: staffName };
    mapTarget = row.actor_staff_id ? { type: 'staff', id: row.actor_staff_id } : null;
  } else if (type.startsWith('INCIDENT_')) {
    const statusLabel = { OPEN: 'abierto', IN_PROGRESS: 'en progreso', RESOLVED: 'resuelto', CANCELLED: 'cancelado' }[metadata.status];
    title = type === 'INCIDENT_EVIDENCE_ADDED' ? 'Evidencia agregada al incidente'
      : type === 'INCIDENT_EVIDENCE_REMOVED' ? 'Evidencia retirada del incidente'
      : type === 'INCIDENT_CREATED' ? 'Incidente reportado'
      : type === 'INCIDENT_ASSIGNED' ? 'Incidente asignado'
        : type === 'INCIDENT_RESOLVED' ? 'Incidente resuelto'
          : type === 'INCIDENT_CANCELLED' ? 'Incidente cancelado' : 'Estado de incidente actualizado';
    message = type.startsWith('INCIDENT_EVIDENCE_') ? incidentTitle
      : type === 'INCIDENT_CREATED' ? (row.event_actor_name ? `${row.event_actor_name} reportó ${incidentTitle}` : incidentTitle)
      : type === 'INCIDENT_ASSIGNED' ? `${incidentTitle}${safeText(row.assigned_staff_name) ? ` · ${row.assigned_staff_name}` : ''}`
        : `${incidentTitle}${statusLabel ? ` · ${statusLabel}` : ''}`;
    subject = row.source_entity_id ? { type: 'incident', id: row.source_entity_id, title: incidentTitle } : null;
    mapTarget = row.source_entity_id && row.incident_latitude != null ? { type: 'incident', id: row.source_entity_id, latitude: Number(row.incident_latitude), longitude: Number(row.incident_longitude) } : null;
  } else if (type.startsWith('ALERT_')) {
    title = type === 'ALERT_ACKNOWLEDGED' ? 'Alerta reconocida' : type === 'ALERT_ASSIGNED' ? 'Alerta asignada' : 'Alerta resuelta';
    message = `${alertTitle}${metadata.assignedStaffId ? ` · ${metadata.assignedStaffId}` : ''}`;
    subject = row.source_entity_id ? { type: 'alert', id: row.source_entity_id, title: alertTitle } : null;
    mapTarget = row.alert_incident_id && row.alert_incident_latitude != null ? { type: 'incident', id: row.alert_incident_id, latitude: Number(row.alert_incident_latitude), longitude: Number(row.alert_incident_longitude) } : null;
  } else if (type === 'ROUTE_STAFF_ASSIGNED' || type === 'ROUTE_STAFF_UNASSIGNED') {
    const assignedName = safeText(metadata.staffName, 'Staff');
    title = type === 'ROUTE_STAFF_ASSIGNED' ? `${assignedName} fue asignado a ${routeName}` : `${assignedName} fue removido de ${routeName}`;
    subject = row.source_entity_id ? { type: 'route', id: row.source_entity_id, name: routeName } : null;
  } else if (type.startsWith('ROUTE_')) {
    const labels = { ROUTE_CREATED: 'creada', ROUTE_UPDATED: 'actualizada', ROUTE_ACTIVATED: 'activada', ROUTE_COMPLETED: 'completada', ROUTE_CANCELLED: 'cancelada' };
    title = type === 'ROUTE_CHECKPOINT_REACHED' ? `${routeName}: ${checkpointName} completado` : `Ruta ${labels[type] || 'actualizada'}`;
    if (type === 'ROUTE_CHECKPOINT_REACHED') message = `Checkpoint ${metadata.sequence || ''}`.trim();
    else {
      const verb = { ROUTE_CREATED: 'creó', ROUTE_UPDATED: 'actualizó', ROUTE_ACTIVATED: 'activó', ROUTE_COMPLETED: 'completó', ROUTE_CANCELLED: 'canceló' }[type];
      message = row.event_actor_name ? `${row.event_actor_name} ${verb || 'actualizó'} ${routeName}` : routeName;
    }
    subject = row.source_entity_id ? { type: 'route', id: row.source_entity_id, name: routeName } : null;
  } else if (type === 'SYSTEM_DEGRADED' || type === 'SYSTEM_RECOVERED') {
    const systemType = safeText(metadata.systemType, 'servicio operativo');
    title = type === 'SYSTEM_DEGRADED' ? 'Servicio operativo degradado' : 'Servicio operativo recuperado';
    message = systemType === 'EMAIL_OPERATIONS_DEGRADED' ? (type === 'SYSTEM_DEGRADED' ? 'La cola de emails operativos está acumulada.' : 'La cola de emails operativos volvió a niveles normales.') : null;
  } else if (type.startsWith('VEHICLE_')) {
    const vehicleName = safeText(metadata.vehicleName, 'Vehículo');
    const labels = { VEHICLE_CREATED: 'fue registrado', VEHICLE_UPDATED: 'fue actualizado', VEHICLE_STATUS_CHANGED: 'cambió de estado', VEHICLE_ROUTE_ASSIGNED: 'fue asignado a una ruta', VEHICLE_ROUTE_UNASSIGNED: 'fue removido de una ruta', VEHICLE_TRACKER_ASSIGNED: 'recibió un tracker', VEHICLE_TRACKER_UNASSIGNED: 'quedó sin tracker' };
    const trackingLabels = { VEHICLE_ONLINE: 'volvió a reportar ubicación', VEHICLE_OFFLINE: 'dejó de reportar ubicación', VEHICLE_STOPPED: 'se detuvo', VEHICLE_MOVING: 'volvió a moverse', VEHICLE_ROUTE_DEVIATED: 'se desvió de la ruta', VEHICLE_ROUTE_RECOVERED: 'volvió a la ruta', VEHICLE_CHECKPOINT_REACHED: 'alcanzó un checkpoint', VEHICLE_DESTINATION_REACHED: 'llegó al destino' };
    title = `${vehicleName} ${trackingLabels[type] || labels[type] || 'fue actualizado'}`;
    subject = row.source_entity_id ? { type: 'vehicle', id: row.source_entity_id, name: vehicleName } : null;
  }

  return {
    id: row.id,
    type,
    category,
    occurredAt: row.occurred_at,
    title: safeText(title, 'Actividad operativa'),
    message,
    severity,
    actor: row.actor_staff_id ? { id: row.actor_staff_id, name: staffName } : null,
    subject,
    entityRef: row.source_entity_id ? { type: type.startsWith('INCIDENT_') ? 'incident' : type.startsWith('ROUTE_') ? 'route' : category.toLowerCase(), id: row.source_entity_id } : null,
    mapTarget,
  };
};

const listOperationalTimeline = async ({ organizationId, eventId, filters = {} }) => {
  const limit = Math.min(Math.max(Number(filters.limit) || DEFAULT_LIMIT, 1), MAX_LIMIT);
  const cursor = decodeCursor(filters.cursor);
  return db.withTenantTransaction(organizationId, async (client) => {
    const params = [organizationId, eventId];
    const conditions = ['oe.organization_id = $1', 'oe.event_id = $2'];
    const add = (condition, value) => { params.push(value); conditions.push(condition.replace('?', `$${params.length}`)); };

    const filterType = String(filters.type || '').toUpperCase();
    if (filterType) {
      const types = CATEGORY_TYPES[filterType] || [filterType];
      if (!types.every((type) => ALL_TYPES.has(type))) throw new AppError('El filtro de timeline no es válido.', 400, 'INVALID_TIMELINE_FILTER');
      conditions.push(`oe.type = ANY($${params.length + 1}::text[])`);
      params.push(types);
    }
    if (filters.staffId) {
      params.push(filters.staffId);
      conditions.push(`(oe.actor_staff_id = $${params.length} OR oe.metadata->>'staffId' = $${params.length})`);
    }
    if (filters.incidentId) add('oe.source_entity_id = ?', filters.incidentId);
    if (filters.checkpointId) add('oe.checkpoint_id = ?', String(filters.checkpointId));
    if (filters.severity) add(`COALESCE(i.severity, oe.metadata->>'severity') = ?`, String(filters.severity).toUpperCase());
    if (filters.from) add('oe.occurred_at >= ?', filters.from);
    if (filters.to) add('oe.occurred_at <= ?', filters.to);
    if (cursor) {
      conditions.push(`(oe.occurred_at, oe.id) < ($${params.length + 1}::timestamptz, $${params.length + 2}::uuid)`);
      params.push(cursor.occurredAt, cursor.id);
    }

    const result = await client.query(`
    SELECT oe.id, oe.type, oe.actor_staff_id, oe.checkpoint_id, oe.source_entity_id,
           oe.occurred_at, oe.metadata,
           staff.full_name AS staff_name,
           checkpoint_data.name AS checkpoint_name,
           i.title AS incident_title, i.type AS incident_type, i.severity AS incident_severity,
           i.latitude AS incident_latitude, i.longitude AS incident_longitude,
           alert_source.title AS alert_title,
           alert_incident.id AS alert_incident_id,
           alert_incident.latitude AS alert_incident_latitude,
           alert_incident.longitude AS alert_incident_longitude,
           route.name AS route_name,
           assigned.full_name AS assigned_staff_name,
           COALESCE(incident_creator.full_name, event_actor.full_name) AS event_actor_name
      FROM operational_events oe
      LEFT JOIN staff ON staff.id = oe.actor_staff_id AND staff.organization_id = oe.organization_id
      LEFT JOIN LATERAL (
        SELECT item->>'name' AS name
          FROM events_base e
          CROSS JOIN LATERAL jsonb_array_elements(COALESCE(e.settings->'checkpoints', '[]'::jsonb)) item
         WHERE e.id = oe.event_id AND item->>'id' = oe.checkpoint_id
         LIMIT 1
      ) checkpoint_data ON TRUE
      LEFT JOIN incidents i ON i.id = oe.source_entity_id AND i.organization_id = oe.organization_id AND i.event_id = oe.event_id
      LEFT JOIN users incident_creator ON incident_creator.id = i.created_by AND incident_creator.organization_id = oe.organization_id
      LEFT JOIN users event_actor ON event_actor.id::text = oe.metadata->>'actorId' AND event_actor.organization_id = oe.organization_id
      LEFT JOIN staff assigned ON assigned.id = i.assigned_staff_id AND assigned.organization_id = oe.organization_id
      LEFT JOIN internal_alerts alert_source ON alert_source.id = oe.source_entity_id AND alert_source.organization_id = oe.organization_id AND alert_source.event_id = oe.event_id
      LEFT JOIN incidents alert_incident ON alert_source.source_type = 'incident' AND alert_incident.id::text = alert_source.source_id AND alert_incident.organization_id = oe.organization_id AND alert_incident.event_id = oe.event_id
      LEFT JOIN routes route ON route.id = oe.source_entity_id AND route.organization_id = oe.organization_id AND route.event_id = oe.event_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY oe.occurred_at DESC, oe.id DESC
     LIMIT $${params.length + 1}`, [...params, limit + 1]);

    const hasMore = result.rows.length > limit;
    const rows = hasMore ? result.rows.slice(0, limit) : result.rows;
    return {
      items: rows.map(serializeOperationalEvent),
      nextCursor: hasMore ? encodeCursor(rows[rows.length - 1]) : null,
      hasMore,
    };
  });
};

module.exports = { CATEGORY_TYPES, encodeCursor, decodeCursor, serializeOperationalEvent, listOperationalTimeline };
