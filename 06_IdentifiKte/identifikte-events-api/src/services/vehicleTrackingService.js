const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { EventEmitter } = require('node:events');
const { evaluateVehicleRouteDeviation, routeDeviationEvents } = require('./routeDeviationService');
const { evaluateVehicleCheckpointAlerts, vehicleCheckpointAlertEvents } = require('./vehicleCheckpointAlertService');
const vehicleTrackingEvents = new EventEmitter();

const OFFLINE_AFTER_MS = 2 * 60 * 1000;
const STOP_RADIUS_METERS = 30;
const RESUME_RADIUS_METERS = 45;
const STOP_MIN_DURATION_MS = 3 * 60 * 1000;

const distanceMeters = (a, b) => {
  const lat = ((Number(a.lat) + Number(b.lat)) / 2) * Math.PI / 180;
  const dLat = (Number(a.lat) - Number(b.lat)) * 111320;
  const dLng = (Number(a.lng) - Number(b.lng)) * 111320 * Math.cos(lat);
  return Math.sqrt((dLat * dLat) + (dLng * dLng));
};

const writeOperationalEvent = async (client, { organizationId, eventId, vehicleId, type, occurredAt, metadata }) => {
  const occurrenceKey = `vehicle:${vehicleId}:${type}:${occurredAt.toISOString()}`;
  const result = await client.query(`INSERT INTO operational_events (organization_id,event_id,type,source_entity_id,occurrence_key,occurred_at,metadata) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb) ON CONFLICT (organization_id,occurrence_key) DO NOTHING RETURNING id`, [organizationId, eventId, type, vehicleId, occurrenceKey, occurredAt, JSON.stringify({ vehicleId, ...metadata })]);
  return result.rows[0]?.id || null;
};

const upsertState = async (client, values) => client.query(`INSERT INTO vehicle_tracking_state (vehicle_id,organization_id,event_id,tracker_staff_id,tracking_status,movement_status,last_location_at,anchor_lat,anchor_lng,movement_since,active_stop_id,offline_since,offline_occurrence_id,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,NOW()) ON CONFLICT (vehicle_id) DO UPDATE SET tracker_staff_id=EXCLUDED.tracker_staff_id,tracking_status=EXCLUDED.tracking_status,movement_status=EXCLUDED.movement_status,last_location_at=EXCLUDED.last_location_at,anchor_lat=EXCLUDED.anchor_lat,anchor_lng=EXCLUDED.anchor_lng,movement_since=EXCLUDED.movement_since,active_stop_id=EXCLUDED.active_stop_id,offline_since=EXCLUDED.offline_since,offline_occurrence_id=EXCLUDED.offline_occurrence_id,updated_at=NOW()`, values);

async function processVehicleLocation({ organizationId, eventId, staffId }) {
  const emitted = await db.withTenantTransaction(organizationId, async (client) => {
    const vehicles = (await client.query(`SELECT v.id, v.tracker_staff_id, vta.starts_at AS tracker_started_at
      FROM vehicles v
      LEFT JOIN vehicle_tracker_assignments vta ON vta.vehicle_id=v.id AND vta.organization_id=v.organization_id AND vta.event_id=v.event_id AND vta.ends_at IS NULL
      WHERE v.organization_id=$1 AND v.event_id=$2 AND v.tracker_mode='STAFF_PHONE' AND v.tracker_staff_id=$3 AND v.status='ACTIVE' AND v.archived_at IS NULL FOR UPDATE OF v` , [organizationId, eventId, staffId])).rows;
    const emitted = [];
    for (const vehicle of vehicles) {
      const latest = (await client.query(`SELECT id, latitude, longitude, accuracy, timestamp FROM staff_locations WHERE organization_id=$1 AND event_id=$2 AND staff_id=$3 AND ($4::timestamptz IS NULL OR timestamp >= $4) ORDER BY timestamp DESC, id DESC LIMIT 1`, [organizationId, eventId, staffId, vehicle.tracker_started_at])).rows[0];
      if (!latest) continue;
      const state = (await client.query('SELECT * FROM vehicle_tracking_state WHERE vehicle_id=$1 FOR UPDATE', [vehicle.id])).rows[0];
      const previousMovement = state?.movement_status || 'UNKNOWN';
      const latestPoint = { lat: latest.latitude, lng: latest.longitude };
      const recent = (await client.query(`SELECT latitude, longitude, timestamp FROM staff_locations WHERE organization_id=$1 AND event_id=$2 AND staff_id=$3 AND ($4::timestamptz IS NULL OR timestamp >= $4) AND timestamp <= $5 ORDER BY timestamp DESC, id DESC LIMIT 20`, [organizationId, eventId, staffId, vehicle.tracker_started_at, latest.timestamp])).rows;
      const oldest = recent[recent.length - 1];
      const span = oldest ? new Date(latest.timestamp).getTime() - new Date(oldest.timestamp).getTime() : 0;
      const withinRadius = recent.length > 1 && recent.every((point) => distanceMeters(latestPoint, { lat: point.latitude, lng: point.longitude }) <= STOP_RADIUS_METERS);
      let movement = previousMovement;
      let movementSince = state?.movement_since || null;
      let activeStopId = state?.active_stop_id || null;
      const transitionEvents = [];
      if (state?.tracking_status === 'OFFLINE') transitionEvents.push({ type: 'VEHICLE_ONLINE', at: new Date(latest.timestamp), metadata: { offlineOccurrenceId: state.offline_occurrence_id || null } });
      if (previousMovement === 'STOPPED' && distanceMeters(latestPoint, { lat: state.anchor_lat, lng: state.anchor_lng }) > RESUME_RADIUS_METERS) {
        movement = 'MOVING';
        movementSince = latest.timestamp;
        if (activeStopId) {
          await client.query('UPDATE vehicle_stops SET ended_at=$1 WHERE id=$2 AND vehicle_id=$3 AND ended_at IS NULL', [latest.timestamp, activeStopId]);
          activeStopId = null;
        }
        transitionEvents.push({ type: 'VEHICLE_MOVING', at: new Date(latest.timestamp) });
      } else if (previousMovement !== 'STOPPED' && withinRadius && span >= STOP_MIN_DURATION_MS) {
        movement = 'STOPPED';
        movementSince = oldest.timestamp;
        const stop = (await client.query(`INSERT INTO vehicle_stops (organization_id,event_id,vehicle_id,started_at,center_lat,center_lng) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id`, [organizationId, eventId, vehicle.id, oldest.timestamp, latest.latitude, latest.longitude])).rows[0];
        activeStopId = stop?.id || activeStopId;
        transitionEvents.push({ type: 'VEHICLE_STOPPED', at: new Date(oldest.timestamp) });
      } else if (previousMovement === 'UNKNOWN') {
        movement = 'MOVING';
        movementSince = latest.timestamp;
      }
      await upsertState(client, [vehicle.id, organizationId, eventId, staffId, 'LIVE', movement, latest.timestamp, latest.latitude, latest.longitude, movementSince, activeStopId, null, null]);
      try {
        const deviationEvents = await evaluateVehicleRouteDeviation(client, { organizationId, eventId, vehicleId: vehicle.id, capturedAt: latest.timestamp, latitude: latest.latitude, longitude: latest.longitude, accuracy: latest.accuracy });
        deviationEvents.forEach((event) => emitted.push(event));
      } catch (error) {
        // Route deviation is derived telemetry; a detector failure must not reject canonical staff GPS ingestion.
      }
      try {
        const checkpointEvents = await evaluateVehicleCheckpointAlerts(client, { organizationId, eventId, vehicleId: vehicle.id, capturedAt: latest.timestamp, latitude: latest.latitude, longitude: latest.longitude, accuracy: latest.accuracy });
        checkpointEvents.forEach((event) => emitted.push(event));
      } catch (error) {
        // Vehicle checkpoint/destination detection is derived telemetry and must not reject staff GPS ingestion.
      }
      for (const event of transitionEvents) {
        const id = await writeOperationalEvent(client, { organizationId, eventId, vehicleId: vehicle.id, type: event.type, occurredAt: event.at, metadata: { movement, ...(event.metadata || {}) } });
        if (id) emitted.push({ id, eventId, vehicleId: vehicle.id, type: event.type });
      }
    }
    return emitted;
  });
  emitted.forEach((event) => (event.channel === 'route-alert' ? routeDeviationEvents.emit('transition', event) : event.channel === 'vehicle-alert' ? vehicleCheckpointAlertEvents.emit('transition', event) : vehicleTrackingEvents.emit('transition', event)));
  return emitted;
}

async function reconcileVehicleOffline() {
  const events = await db.withGlobalTransaction({ actor: { type: 'worker', name: 'vehicle-tracking' }, reason: 'reconcile-vehicle-tracking' }, async (client) => {
    const candidates = (await client.query(`SELECT v.id, v.organization_id, v.event_id, s.last_location_at, s.tracker_staff_id FROM vehicle_tracking_state s JOIN vehicles v ON v.id=s.vehicle_id AND v.organization_id=s.organization_id AND v.event_id=s.event_id JOIN events_base e ON e.id=v.event_id WHERE v.status='ACTIVE' AND v.archived_at IS NULL AND v.tracker_mode='STAFF_PHONE' AND s.tracking_status='LIVE' AND e.status NOT IN ('finished','cancelled','archived') AND s.last_location_at < NOW() - INTERVAL '2 minutes' FOR UPDATE OF s`).catch(() => ({ rows: [] }))).rows;
    const events = [];
    for (const row of candidates) {
      await client.query(`UPDATE vehicle_tracking_state SET tracking_status='OFFLINE', movement_status='UNKNOWN', active_stop_id=NULL, offline_since=COALESCE(offline_since, NOW()), offline_occurrence_id=COALESCE(offline_occurrence_id, gen_random_uuid()), updated_at=NOW() WHERE vehicle_id=$1 AND tracking_status='LIVE'`, [row.id]);
      await client.query('UPDATE vehicle_stops SET ended_at=$1 WHERE vehicle_id=$2 AND ended_at IS NULL', [row.last_location_at, row.id]);
      const id = await writeOperationalEvent(client, { organizationId: row.organization_id, eventId: row.event_id, vehicleId: row.id, type: 'VEHICLE_OFFLINE', occurredAt: new Date(), metadata: {} });
      if (id) events.push({ id, eventId: row.event_id, vehicleId: row.id, type: 'VEHICLE_OFFLINE' });
    }
    return events;
  });
  events.forEach((event) => vehicleTrackingEvents.emit('transition', event));
  return events;
}

async function listVehicleStops({ organizationId, eventId, vehicleId, from, to, limit = 100 }) {
  return db.withTenantTransaction(organizationId, async (client) => {
    const end = to ? new Date(to) : new Date();
    const start = from ? new Date(from) : new Date(end.getTime() - 24 * 60 * 60 * 1000);
    const pageSize = Math.min(Math.max(Number(limit) || 100, 1), 500);
    const rows = (await client.query(`SELECT id,started_at,ended_at,center_lat,center_lng FROM vehicle_stops WHERE organization_id=$1 AND event_id=$2 AND vehicle_id=$3 AND started_at >= $4 AND started_at <= $5 ORDER BY started_at DESC LIMIT $6`, [organizationId, eventId, vehicleId, start, end, pageSize])).rows;
    return { items: rows.map((row) => ({ id: row.id, startedAt: row.started_at, endedAt: row.ended_at, durationSeconds: Math.max(0, Math.floor(((row.ended_at || new Date()).getTime() - row.started_at.getTime()) / 1000)), active: !row.ended_at, location: { lat: Number(row.center_lat), lng: Number(row.center_lng) } })) };
  });
}

module.exports = { OFFLINE_AFTER_MS, STOP_RADIUS_METERS, RESUME_RADIUS_METERS, STOP_MIN_DURATION_MS, distanceMeters, processVehicleLocation, reconcileVehicleOffline, listVehicleStops, vehicleTrackingEvents };
