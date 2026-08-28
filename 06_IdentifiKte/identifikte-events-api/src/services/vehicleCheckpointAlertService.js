const { randomUUID } = require('node:crypto');
const { EventEmitter } = require('node:events');

const CHECKPOINT_RULE = 'VEHICLE_CHECKPOINT_REACHED';
const DESTINATION_RULE = 'VEHICLE_DESTINATION_REACHED';
const vehicleCheckpointAlertEvents = new EventEmitter();

const distanceMeters = (a, b) => {
  const lat = ((Number(a.lat) + Number(b.lat)) / 2) * Math.PI / 180;
  const dLat = (Number(a.lat) - Number(b.lat)) * 111320;
  const dLng = (Number(a.lng) - Number(b.lng)) * 111320 * Math.cos(lat);
  return Math.sqrt((dLat * dLat) + (dLng * dLng));
};

const writeOperationalEvent = async (client, { organizationId, eventId, vehicleId, type, occurredAt, metadata }) => {
  const occurrenceId = metadata.occurrenceId || randomUUID();
  const occurrenceKey = `vehicle:${vehicleId}:${type}:${occurrenceId}`;
  const result = await client.query(`INSERT INTO operational_events (organization_id,event_id,type,source_entity_id,occurrence_key,occurred_at,metadata) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb) ON CONFLICT (organization_id,occurrence_key) DO NOTHING RETURNING id`, [organizationId, eventId, type, vehicleId, occurrenceKey, occurredAt, JSON.stringify({ vehicleId, ...metadata, occurrenceId })]);
  return { id: result.rows[0]?.id || null, occurrenceId };
};

const createAlert = async (client, { organizationId, eventId, vehicleId, vehicleName, ruleType, severity, occurrenceId, routeId, checkpointId, checkpointName, occurredAt }) => {
  const destination = ruleType === DESTINATION_RULE;
  const title = destination ? 'Vehículo llegó al destino' : 'Vehículo alcanzó un checkpoint';
  const message = destination ? `${vehicleName} llegó al destino de su ruta.` : `${vehicleName} alcanzó ${checkpointName || 'un checkpoint'}.`;
  const idempotencyKey = `vehicle-${destination ? 'destination' : 'checkpoint'}-alert:${vehicleId}:${occurrenceId}`;
  const result = await client.query(`INSERT INTO internal_alerts (organization_id,event_id,idempotency_key,source_type,source_id,audience,severity,title,message,metadata) VALUES ($1,$2,$3,'vehicle',$4,'admins',$5,$6,$7,$8::jsonb) ON CONFLICT (organization_id,idempotency_key) DO NOTHING RETURNING id`, [organizationId, eventId, idempotencyKey, vehicleId, severity, title, message, JSON.stringify({ ruleType, occurrenceId, vehicleId, routeId, checkpointId, checkpointName, occurredAt })]);
  return result.rows[0] ? { alertId: result.rows[0].id, type: 'created' } : null;
};

async function evaluateVehicleCheckpointAlerts(client, { organizationId, eventId, vehicleId, capturedAt, latitude, longitude, accuracy }) {
  if (accuracy != null && Number(accuracy) > 200) return [];
  const vehicle = (await client.query(`SELECT v.id, v.name, v.route_id, r.status AS route_status, e.settings FROM vehicles v JOIN routes r ON r.id=v.route_id AND r.organization_id=v.organization_id AND r.event_id=v.event_id JOIN events_base e ON e.id=v.event_id AND e.organization_id=v.organization_id WHERE v.id=$1 AND v.organization_id=$2 AND v.event_id=$3 AND v.status='ACTIVE' AND v.tracker_mode='STAFF_PHONE' AND v.archived_at IS NULL AND r.status='ACTIVE'`, [vehicleId, organizationId, eventId])).rows[0];
  if (!vehicle) return [];
  const configured = Array.isArray(vehicle.settings?.checkpoints) ? vehicle.settings.checkpoints : [];
  const routeItems = (await client.query(`SELECT checkpoint_id, sequence FROM route_checkpoints WHERE route_id=$1 ORDER BY sequence ASC`, [vehicle.route_id])).rows;
  if (!routeItems.length) return [];
  const checkpointById = new Map(configured.filter((checkpoint) => checkpoint?.active !== false).map((checkpoint) => [String(checkpoint.id), checkpoint]));
  const candidates = routeItems.map((item) => ({ ...item, checkpoint: checkpointById.get(String(item.checkpoint_id)) })).filter((item) => item.checkpoint?.lat != null && item.checkpoint?.lng != null);
  const states = (await client.query(`SELECT checkpoint_id, is_inside FROM vehicle_checkpoint_states WHERE organization_id=$1 AND event_id=$2 AND vehicle_id=$3 AND route_id=$4`, [organizationId, eventId, vehicleId, vehicle.route_id])).rows;
  const stateMap = new Map(states.map((row) => [String(row.checkpoint_id), row]));
  const events = [];
  for (const item of candidates) {
    const checkpoint = item.checkpoint;
    const inside = distanceMeters({ lat: latitude, lng: longitude }, { lat: checkpoint.lat, lng: checkpoint.lng }) <= (Number(checkpoint.radius) || 50);
    const previous = stateMap.get(String(item.checkpoint_id));
    await client.query(`INSERT INTO vehicle_checkpoint_states (organization_id,event_id,vehicle_id,route_id,checkpoint_id,is_inside,last_transition_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,NOW()) ON CONFLICT (vehicle_id,route_id,checkpoint_id) DO UPDATE SET is_inside=EXCLUDED.is_inside,last_transition_at=CASE WHEN vehicle_checkpoint_states.is_inside IS DISTINCT FROM EXCLUDED.is_inside THEN EXCLUDED.last_transition_at ELSE vehicle_checkpoint_states.last_transition_at END,updated_at=NOW()`, [organizationId, eventId, vehicleId, vehicle.route_id, item.checkpoint_id, inside, capturedAt]);
    if (!inside || previous?.is_inside === true) continue;
    const priorItems = candidates.filter((candidate) => Number(candidate.sequence) < Number(item.sequence));
    if (priorItems.length) {
      const priorVisits = (await client.query(`SELECT checkpoint_id FROM vehicle_checkpoint_visits WHERE organization_id=$1 AND event_id=$2 AND vehicle_id=$3 AND route_id=$4 AND checkpoint_id = ANY($5::text[]) GROUP BY checkpoint_id`, [organizationId, eventId, vehicleId, vehicle.route_id, priorItems.map((candidate) => candidate.checkpoint_id)])).rows;
      if (priorVisits.length !== priorItems.length) continue;
    }
    const visit = (await client.query(`INSERT INTO vehicle_checkpoint_visits (organization_id,event_id,vehicle_id,route_id,checkpoint_id,captured_at,latitude,longitude) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (vehicle_id,route_id,checkpoint_id,captured_at) DO NOTHING RETURNING id`, [organizationId, eventId, vehicleId, vehicle.route_id, item.checkpoint_id, capturedAt, latitude, longitude])).rows[0];
    if (!visit) continue;
    const occurrenceId = visit.id;
    await client.query(`UPDATE vehicle_checkpoint_states SET last_visit_id=$1 WHERE vehicle_id=$2 AND route_id=$3 AND checkpoint_id=$4`, [visit.id, vehicleId, vehicle.route_id, item.checkpoint_id]);
    const checkpointEvent = await writeOperationalEvent(client, { organizationId, eventId, vehicleId, type: 'VEHICLE_CHECKPOINT_REACHED', occurredAt: new Date(capturedAt), metadata: { occurrenceId, routeId: vehicle.route_id, checkpointId: item.checkpoint_id, checkpointName: checkpoint.name, sequence: item.sequence } });
    if (checkpointEvent.id) events.push({ channel: 'operational', id: checkpointEvent.id, eventId, vehicleId, type: 'VEHICLE_CHECKPOINT_REACHED' });
    const finalCheckpoint = Number(item.sequence) === Math.max(...routeItems.map((routeItem) => Number(routeItem.sequence)));
    let destinationReachedNow = false;
    if (finalCheckpoint) {
      const destinationAlreadyReached = (await client.query(`SELECT 1 FROM operational_events WHERE organization_id=$1 AND event_id=$2 AND source_entity_id=$3 AND type='VEHICLE_DESTINATION_REACHED' AND metadata->>'routeId'=$4 LIMIT 1`, [organizationId, eventId, vehicleId, String(vehicle.route_id)])).rows[0];
      if (!destinationAlreadyReached) {
        destinationReachedNow = true;
        const destinationEvent = await writeOperationalEvent(client, { organizationId, eventId, vehicleId, type: 'VEHICLE_DESTINATION_REACHED', occurredAt: new Date(capturedAt), metadata: { occurrenceId, routeId: vehicle.route_id, checkpointId: item.checkpoint_id, checkpointName: checkpoint.name } });
        if (destinationEvent.id) events.push({ channel: 'operational', id: destinationEvent.id, eventId, vehicleId, type: 'VEHICLE_DESTINATION_REACHED' });
      }
    }
    const rules = (await client.query(`SELECT type, enabled, severity FROM vehicle_route_alert_rules WHERE organization_id=$1 AND event_id=$2 AND type = ANY($3::text[])`, [organizationId, eventId, [CHECKPOINT_RULE, DESTINATION_RULE]])).rows;
    const checkpointRule = rules.find((rule) => rule.type === CHECKPOINT_RULE);
    if (checkpointRule?.enabled) { const alert = await createAlert(client, { organizationId, eventId, vehicleId, vehicleName: vehicle.name, ruleType: CHECKPOINT_RULE, severity: checkpointRule.severity, occurrenceId, routeId: vehicle.route_id, checkpointId: item.checkpoint_id, checkpointName: checkpoint.name, occurredAt: capturedAt }); if (alert) events.push({ channel: 'vehicle-alert', eventId, vehicleId, ...alert }); }
    if (finalCheckpoint && destinationReachedNow) {
      const destinationRule = rules.find((rule) => rule.type === DESTINATION_RULE);
      if (destinationRule?.enabled) { const alert = await createAlert(client, { organizationId, eventId, vehicleId, vehicleName: vehicle.name, ruleType: DESTINATION_RULE, severity: destinationRule.severity, occurrenceId, routeId: vehicle.route_id, checkpointId: item.checkpoint_id, checkpointName: checkpoint.name, occurredAt: capturedAt }); if (alert) events.push({ channel: 'vehicle-alert', eventId, vehicleId, ...alert }); }
    }
  }
  return events;
}

module.exports = { CHECKPOINT_RULE, DESTINATION_RULE, evaluateVehicleCheckpointAlerts, vehicleCheckpointAlertEvents };
