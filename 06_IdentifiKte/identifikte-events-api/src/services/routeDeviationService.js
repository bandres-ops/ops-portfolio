const { EventEmitter } = require('node:events');
const db = require('../config/database');

const ROUTE_DEVIATION_TYPE = 'ROUTE_DEVIATION';
const DEVIATION_DISTANCES = Object.freeze([50, 100, 150, 250, 500]);
const DEVIATION_DURATIONS = Object.freeze([30, 60, 120, 300]);
const DEFAULT_DISTANCE_METERS = 100;
const DEFAULT_DURATION_SECONDS = 60;
const ACCURACY_MULTIPLIER = 1;
const EXIT_MARGIN = 0.7;
const routeDeviationEvents = new EventEmitter();

const toRadians = (value) => Number(value) * Math.PI / 180;
const project = (point, referenceLat) => ({
  x: Number(point[0]) * 111320 * Math.cos(toRadians(referenceLat)),
  y: Number(point[1]) * 111320,
});

const distancePointToSegment = (point, start, end) => {
  const referenceLat = (Number(point[1]) + Number(start[1]) + Number(end[1])) / 3;
  const p = project(point, referenceLat); const a = project(start, referenceLat); const b = project(end, referenceLat);
  const dx = b.x - a.x; const dy = b.y - a.y; const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared)) : 0;
  const x = a.x + t * dx; const y = a.y + t * dy;
  return Math.sqrt(((p.x - x) ** 2) + ((p.y - y) ** 2));
};

const parseLineString = (geometry) => {
  const value = typeof geometry === 'string' ? (() => { try { return JSON.parse(geometry); } catch { return null; } })() : geometry;
  if (!value || value.type !== 'LineString' || !Array.isArray(value.coordinates) || value.coordinates.length < 2) return null;
  if (value.coordinates.some((pair) => !Array.isArray(pair) || pair.length < 2 || !Number.isFinite(Number(pair[0])) || !Number.isFinite(Number(pair[1])))) return null;
  return value.coordinates;
};

const distanceToLineString = (point, geometry) => {
  const coordinates = parseLineString(geometry);
  if (!coordinates || !Number.isFinite(Number(point.lat)) || !Number.isFinite(Number(point.lng))) return null;
  let minimum = Infinity;
  for (let index = 1; index < coordinates.length; index += 1) minimum = Math.min(minimum, distancePointToSegment([point.lng, point.lat], coordinates[index - 1], coordinates[index]));
  return Number.isFinite(minimum) ? minimum : null;
};

const ruleConfig = (row) => {
  let config = {};
  try { config = row?.config && typeof row.config === 'object' ? row.config : JSON.parse(row?.config || '{}'); } catch { config = {}; }
  const distanceMeters = Number(config.distanceMeters);
  const durationSeconds = Number(config.durationSeconds);
  return {
    enabled: row?.enabled === true,
    severity: row?.severity || 'WARNING',
    distanceMeters: DEVIATION_DISTANCES.includes(distanceMeters) ? distanceMeters : DEFAULT_DISTANCE_METERS,
    durationSeconds: DEVIATION_DURATIONS.includes(durationSeconds) ? durationSeconds : DEFAULT_DURATION_SECONDS,
  };
};

const writeEvent = async (client, { organizationId, eventId, vehicleId, type, occurredAt, metadata }) => {
  const occurrenceKey = `vehicle:${vehicleId}:${type}:${occurredAt.toISOString()}`;
  const result = await client.query(`INSERT INTO operational_events (organization_id,event_id,type,source_entity_id,occurrence_key,occurred_at,metadata) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb) ON CONFLICT (organization_id,occurrence_key) DO NOTHING RETURNING id`, [organizationId, eventId, type, vehicleId, occurrenceKey, occurredAt, JSON.stringify({ vehicleId, ...metadata })]);
  return result.rows[0]?.id || null;
};

const resolveDeviationAlert = async (client, { organizationId, eventId, vehicleId, occurrenceId }) => {
  if (!occurrenceId) return [];
  const result = await client.query(`UPDATE internal_alerts SET status='RESOLVED', resolved_at=COALESCE(resolved_at,NOW()), resolution_note=COALESCE(resolution_note,'El vehículo volvió al recorrido asignado.'), updated_at=NOW() WHERE organization_id=$1 AND event_id=$2 AND source_type='vehicle' AND source_id=$3 AND status IN ('OPEN','ACKNOWLEDGED') AND metadata->>'ruleType'=$4 AND metadata->>'deviationOccurrenceId'=$5 RETURNING id`, [organizationId, eventId, vehicleId, ROUTE_DEVIATION_TYPE, occurrenceId]);
  return result.rows.map((row) => ({ channel: 'route-alert', eventId, alertId: row.id, vehicleId, type: 'resolved' }));
};

const createDeviationAlert = async (client, { organizationId, eventId, vehicleId, vehicleName, routeId, routeName, rule, occurrenceId, deviatedSince, maxDistanceMeters }) => {
  if (!rule.enabled) return [];
  const roundedDistance = Math.round(maxDistanceMeters / 10) * 10;
  const suffix = routeName ? ` de ${routeName}` : '';
  const result = await client.query(`INSERT INTO internal_alerts (organization_id,event_id,idempotency_key,source_type,source_id,audience,severity,title,message,metadata) VALUES ($1,$2,$3,'vehicle',$4,'admins',$5,'Vehículo fuera de ruta',$6,$7::jsonb) ON CONFLICT (organization_id,idempotency_key) DO NOTHING RETURNING id`, [organizationId, eventId, `vehicle-route-deviation-alert:${vehicleId}:${occurrenceId}`, vehicleId, rule.severity, `${vehicleName} lleva ${rule.durationSeconds >= 60 ? Math.floor(rule.durationSeconds / 60) + ' minutos' : rule.durationSeconds + ' segundos'} fuera de la ruta${suffix}${roundedDistance >= rule.distanceMeters ? ` (~${roundedDistance} m)` : ''}.`, JSON.stringify({ ruleType: ROUTE_DEVIATION_TYPE, vehicleId, routeId, deviationOccurrenceId: occurrenceId, deviatedSince, configuredDistanceMeters: rule.distanceMeters, durationSeconds: rule.durationSeconds, maxDistanceMeters: roundedDistance })]);
  return result.rows[0] ? [{ channel: 'route-alert', eventId, alertId: result.rows[0].id, vehicleId, type: 'created' }] : [];
};

async function evaluateVehicleRouteDeviation(client, { organizationId, eventId, vehicleId, capturedAt, latitude, longitude, accuracy, reconcile = false }) {
  const vehicle = (await client.query(`SELECT v.id,v.name,v.route_id,r.name AS route_name,r.status AS route_status,r.geometry,rule.enabled,rule.severity,rule.config FROM vehicles v JOIN routes r ON r.id=v.route_id AND r.organization_id=v.organization_id AND r.event_id=v.event_id LEFT JOIN vehicle_route_alert_rules rule ON rule.organization_id=v.organization_id AND rule.event_id=v.event_id AND rule.type=$3 WHERE v.id=$1 AND v.organization_id=$2 AND v.status='ACTIVE' AND v.archived_at IS NULL AND v.route_id IS NOT NULL`, [vehicleId, organizationId, ROUTE_DEVIATION_TYPE])).rows[0];
  if (!vehicle || vehicle.route_status !== 'ACTIVE') return [];
  const rule = ruleConfig(vehicle);
  const distance = distanceToLineString({ lat: latitude, lng: longitude }, vehicle.geometry);
  if (distance == null || (accuracy != null && Number(accuracy) > distance * ACCURACY_MULTIPLIER)) return [];
  const pointAt = new Date(capturedAt); if (!Number.isFinite(pointAt.getTime())) return [];
  const at = reconcile ? new Date() : pointAt;
  const state = (await client.query('SELECT * FROM vehicle_route_deviation_state WHERE vehicle_id=$1 FOR UPDATE', [vehicleId])).rows[0];
  const previous = state && String(state.route_id) === String(vehicle.route_id) ? state : null;
  if (!reconcile && previous?.last_position_at && pointAt <= new Date(previous.last_position_at)) return [];
  const enterDistance = rule.distanceMeters; const exitDistance = enterDistance * EXIT_MARGIN;
  let nextState = 'ON_ROUTE'; let candidateSince = null; let deviatedSince = null; let occurrenceId = null; let maxDistance = distance; const events = [];
  if (previous?.state === 'DEVIATED') {
    if (distance > exitDistance) { nextState = 'DEVIATED'; deviatedSince = previous.deviated_since; occurrenceId = previous.occurrence_id; maxDistance = Math.max(Number(previous.max_distance_meters || 0), distance); }
    else { events.push(...await resolveDeviationAlert(client, { organizationId, eventId, vehicleId, occurrenceId: previous.occurrence_id })); const id = await writeEvent(client, { organizationId, eventId, vehicleId, type: 'VEHICLE_ROUTE_RECOVERED', occurredAt: at, metadata: { routeId: vehicle.route_id, occurrenceId: previous.occurrence_id } }); if (id) events.push({ channel: 'operational', id, eventId, vehicleId, type: 'VEHICLE_ROUTE_RECOVERED' }); }
  } else if (previous?.state === 'DEVIATION_CANDIDATE') {
    candidateSince = previous.candidate_since;
    if (distance <= exitDistance) { candidateSince = null; }
    else if (at.getTime() - new Date(candidateSince).getTime() >= rule.durationSeconds * 1000) { nextState = 'DEVIATED'; deviatedSince = candidateSince; occurrenceId = previous.occurrence_id || require('node:crypto').randomUUID(); const id = await writeEvent(client, { organizationId, eventId, vehicleId, type: 'VEHICLE_ROUTE_DEVIATED', occurredAt: at, metadata: { routeId: vehicle.route_id, occurrenceId, distanceMeters: Math.round(distance / 10) * 10 } }); if (id) events.push({ channel: 'operational', id, eventId, vehicleId, type: 'VEHICLE_ROUTE_DEVIATED' }); events.push(...await createDeviationAlert(client, { organizationId, eventId, vehicleId, vehicleName: vehicle.name, routeId: vehicle.route_id, routeName: vehicle.route_name, rule, occurrenceId, deviatedSince, maxDistanceMeters: distance })); }
    else { nextState = 'DEVIATION_CANDIDATE'; maxDistance = Math.max(Number(previous.max_distance_meters || 0), distance); }
  } else if (distance > enterDistance) { nextState = 'DEVIATION_CANDIDATE'; candidateSince = at; occurrenceId = require('node:crypto').randomUUID(); }
  await client.query(`INSERT INTO vehicle_route_deviation_state (vehicle_id,organization_id,event_id,route_id,state,candidate_since,deviated_since,max_distance_meters,last_distance_meters,last_position_at,occurrence_id,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW()) ON CONFLICT (vehicle_id) DO UPDATE SET organization_id=EXCLUDED.organization_id,event_id=EXCLUDED.event_id,route_id=EXCLUDED.route_id,state=EXCLUDED.state,candidate_since=EXCLUDED.candidate_since,deviated_since=EXCLUDED.deviated_since,max_distance_meters=EXCLUDED.max_distance_meters,last_distance_meters=EXCLUDED.last_distance_meters,last_position_at=EXCLUDED.last_position_at,occurrence_id=EXCLUDED.occurrence_id,updated_at=NOW()`, [vehicleId, organizationId, eventId, vehicle.route_id, nextState, candidateSince, deviatedSince, maxDistance, distance, pointAt, occurrenceId]);
  return events;
}

const reconcileVehicleRouteDeviations = async () => {
  const emitted = await db.withGlobalTransaction({ actor: { type: 'worker', name: 'vehicle-route-deviation' }, reason: 'reconcile-vehicle-route-deviation' }, async (client) => {
    const events = [];
    const recovered = await client.query(`UPDATE internal_alerts ia SET status='RESOLVED', resolved_at=COALESCE(ia.resolved_at,NOW()), resolution_note=COALESCE(ia.resolution_note,'La desviación dejó de estar activa.'), updated_at=NOW() WHERE ia.source_type='vehicle' AND ia.status IN ('OPEN','ACKNOWLEDGED') AND ia.metadata->>'ruleType'=$1 AND NOT EXISTS (SELECT 1 FROM vehicle_route_deviation_state ds JOIN vehicles v ON v.id=ds.vehicle_id AND v.organization_id=ds.organization_id AND v.event_id=ds.event_id JOIN routes r ON r.id=v.route_id AND r.organization_id=v.organization_id AND r.event_id=v.event_id WHERE ds.organization_id=ia.organization_id AND ds.event_id=ia.event_id AND ds.vehicle_id::text=ia.source_id AND ds.state='DEVIATED' AND ds.occurrence_id::text=ia.metadata->>'deviationOccurrenceId' AND v.status='ACTIVE' AND v.archived_at IS NULL AND r.status='ACTIVE') RETURNING ia.id,ia.event_id,ia.source_id`, [ROUTE_DEVIATION_TYPE]);
    recovered.rows.forEach((row) => events.push({ channel: 'route-alert', eventId: row.event_id, alertId: row.id, vehicleId: row.source_id, type: 'resolved' }));
    const candidates = (await client.query(`SELECT ds.vehicle_id,ds.organization_id,ds.event_id,ds.last_position_at,ds.last_distance_meters,ds.state,vts.anchor_lat,vts.anchor_lng FROM vehicle_route_deviation_state ds JOIN vehicles v ON v.id=ds.vehicle_id AND v.organization_id=ds.organization_id AND v.event_id=ds.event_id JOIN vehicle_tracking_state vts ON vts.vehicle_id=v.id AND vts.organization_id=v.organization_id AND vts.event_id=v.event_id JOIN routes r ON r.id=v.route_id AND r.organization_id=v.organization_id AND r.event_id=v.event_id WHERE ds.state IN ('DEVIATION_CANDIDATE','DEVIATED') AND v.status='ACTIVE' AND v.archived_at IS NULL AND v.tracker_mode='STAFF_PHONE' AND vts.tracking_status='LIVE' AND r.status='ACTIVE' AND vts.anchor_lat IS NOT NULL AND vts.anchor_lng IS NOT NULL`).catch(() => ({ rows: [] }))).rows;
    for (const row of candidates) {
      const next = await evaluateVehicleRouteDeviation(client, { organizationId: row.organization_id, eventId: row.event_id, vehicleId: row.vehicle_id, capturedAt: row.last_position_at, latitude: row.anchor_lat, longitude: row.anchor_lng, accuracy: null, reconcile: true });
      events.push(...next);
    }
    return events;
  });
  emitted.forEach((event) => routeDeviationEvents.emit('transition', event));
  return emitted;
};

module.exports = { ROUTE_DEVIATION_TYPE, DEVIATION_DISTANCES, DEVIATION_DURATIONS, DEFAULT_DISTANCE_METERS, DEFAULT_DURATION_SECONDS, EXIT_MARGIN, distanceToLineString, parseLineString, ruleConfig, evaluateVehicleRouteDeviation, reconcileVehicleRouteDeviations, routeDeviationEvents };
