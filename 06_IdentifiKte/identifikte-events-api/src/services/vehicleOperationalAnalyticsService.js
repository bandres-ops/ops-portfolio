const db = require('../config/database');
const { resolveOperationalWindow } = require('./operationalAnalyticsWindow');
const { boundedRatio, durationSeconds } = require('./operationalAnalyticsMath');

const date = (value) => value ? new Date(value) : null;
const interval = (start, end, window) => { const a = Math.max(date(start).getTime(), window.start.getTime()); const b = Math.min(date(end).getTime(), window.end.getTime()); return b > a ? [a, b] : null; };
const episodes = (events, vehicleId, type, window) => events.filter((event) => String(event.source_entity_id || '') === String(vehicleId) && event.type === type).sort((a, b) => date(a.occurred_at) - date(b.occurred_at));

function calculateVehicleAnalytics({ event, vehicles = [], assignments = [], operationalEvents = [], stops = [], deviations = [], now = new Date() }) {
  const window = resolveOperationalWindow({ event, now });
  if (!window) return null;
  const byVehicle = vehicles.filter((vehicle) => vehicle.status === 'ACTIVE' && vehicle.tracker_mode === 'STAFF_PHONE').map((vehicle) => {
    const assignment = assignments.filter((item) => String(item.vehicle_id) === String(vehicle.id)).sort((a, b) => date(a.starts_at) - date(b.starts_at));
    const expected = assignment.map((item) => interval(item.starts_at, item.ends_at || window.end, window)).filter(Boolean);
    const expectedSeconds = durationSeconds(expected);
    const online = []; const offline = [];
    const onlineEvents = episodes(operationalEvents, vehicle.id, 'VEHICLE_ONLINE', window);
    const offlineEvents = episodes(operationalEvents, vehicle.id, 'VEHICLE_OFFLINE', window).filter((item, index, list) => index === list.findIndex((candidate) => new Date(candidate.occurred_at).getTime() === new Date(item.occurred_at).getTime()));
    const transitions = operationalEvents.filter((item) => String(item.source_entity_id || '') === String(vehicle.id) && ['VEHICLE_ONLINE','VEHICLE_OFFLINE'].includes(item.type)).sort((a, b) => date(a.occurred_at) - date(b.occurred_at));
    let onlineStart = null;
    for (const transition of transitions) { if (transition.type === 'VEHICLE_ONLINE' && !onlineStart) onlineStart = transition.occurred_at; if (transition.type === 'VEHICLE_OFFLINE' && onlineStart) { const bounded = interval(onlineStart, transition.occurred_at, window); if (bounded) online.push(bounded); onlineStart = null; } }
    if (onlineStart) { const bounded = interval(onlineStart, window.end, window); if (bounded) online.push(bounded); }
    for (const transition of offlineEvents) { const priorOnline = onlineEvents.some((item) => date(item.occurred_at) < date(transition.occurred_at)); if (!priorOnline) continue; const nextOnline = onlineEvents.find((item) => date(item.occurred_at) > date(transition.occurred_at)); const bounded = interval(transition.occurred_at, nextOnline?.occurred_at || window.end, window); if (bounded) offline.push(bounded); }
    const clipToExpected = (candidate) => expected.some(([a, b]) => { const clipped = [Math.max(a, candidate[0]), Math.min(b, candidate[1])]; if (clipped[1] > clipped[0]) { candidate[0] = clipped[0]; candidate[1] = clipped[1]; return true; } return false; }) ? candidate : null;
    const boundedOnline = online.map((candidate) => clipToExpected([...candidate])).filter(Boolean);
    const boundedOffline = offline.map((candidate) => clipToExpected([...candidate])).filter(Boolean);
    const onlineSeconds = durationSeconds(boundedOnline); const offlineSeconds = Math.min(Math.max(0, expectedSeconds - onlineSeconds), expectedSeconds); const vehicleStops = stops.filter((stop) => String(stop.vehicle_id) === String(vehicle.id)); const vehicleDeviations = deviations.filter((item) => String(item.vehicle_id) === String(vehicle.id));
    const clipDuration = (start, end) => { const bounded = interval(start, end || window.end, window); return bounded ? Math.max(0, (bounded[1] - bounded[0]) / 1000) : 0; };
    const deviationOccurrences = new Map();
    for (const fact of vehicleDeviations.sort((a, b) => date(a.occurred_at || a.deviated_since) - date(b.occurred_at || b.deviated_since))) { const occurrenceId = String(fact.metadata?.occurrenceId || fact.metadata?.occurrence_id || `${fact.vehicle_id}:${fact.occurred_at || fact.deviated_since}`); if (fact.type === 'VEHICLE_ROUTE_DEVIATED' && !deviationOccurrences.has(occurrenceId)) deviationOccurrences.set(occurrenceId, { startedAt: fact.occurred_at, endedAt: null }); if (fact.type === 'VEHICLE_ROUTE_RECOVERED' && deviationOccurrences.has(occurrenceId)) deviationOccurrences.get(occurrenceId).endedAt = fact.occurred_at; }
    const deviationDurations = [...deviationOccurrences.values()].map((item) => clipDuration(item.startedAt, item.endedAt));
    return { vehicleId: vehicle.id, label: vehicle.name, routeId: vehicle.route_id || null, assignedWindowSeconds: expectedSeconds, onlineSeconds, offlineSeconds, uptimeRatio: boundedRatio(onlineSeconds, expectedSeconds), offlineEpisodes: boundedOffline.length, longestOfflineSeconds: boundedOffline.length ? Math.max(...boundedOffline.map(([a, b]) => (b - a) / 1000)) : 0, stoppedEpisodes: vehicleStops.length, stoppedSeconds: vehicleStops.reduce((sum, stop) => sum + clipDuration(stop.started_at, stop.ended_at), 0), deviationCount: deviationOccurrences.size, deviationSeconds: deviationDurations.reduce((sum, value) => sum + value, 0), checkpointReachedCount: vehicleDeviations.filter((item) => item.type === 'VEHICLE_CHECKPOINT_REACHED').length, destinationReachedCount: vehicleDeviations.filter((item) => item.type === 'VEHICLE_DESTINATION_REACHED').length, dataQuality: { status: expectedSeconds ? 'COMPLETE' : 'NO_EXPECTED_TRACKING', warnings: expectedSeconds ? [] : ['NO_EXPECTED_TRACKING'] } };
  });
  const expectedSeconds = byVehicle.reduce((sum, item) => sum + item.assignedWindowSeconds, 0); const onlineSeconds = byVehicle.reduce((sum, item) => sum + item.onlineSeconds, 0);
  return { metricVersion: 'v1', window: { start: window.start.toISOString(), end: window.end.toISOString(), status: window.status }, vehicles: byVehicle, summary: { expectedCount: byVehicle.length, expectedSeconds, onlineSeconds, offlineSeconds: byVehicle.reduce((sum, item) => sum + item.offlineSeconds, 0), uptimeRatio: boundedRatio(onlineSeconds, expectedSeconds), offlineEpisodes: byVehicle.reduce((sum, item) => sum + item.offlineEpisodes, 0), longestOfflineSeconds: byVehicle.length ? Math.max(...byVehicle.map((item) => item.longestOfflineSeconds)) : 0, stoppedEpisodes: byVehicle.reduce((sum, item) => sum + item.stoppedEpisodes, 0), stoppedSeconds: byVehicle.reduce((sum, item) => sum + item.stoppedSeconds, 0), deviationCount: byVehicle.reduce((sum, item) => sum + item.deviationCount, 0), deviationSeconds: byVehicle.reduce((sum, item) => sum + item.deviationSeconds, 0), dataQuality: { status: byVehicle.length ? 'COMPLETE' : 'NOT_APPLICABLE', warnings: byVehicle.length ? [] : ['NO_EXPECTED_VEHICLES'] } } };
}

async function loadVehicleAnalyticsInputs(client, organizationId, eventId) {
  const [event, vehicles, assignments, events, stops, deviations] = await Promise.all([
    client.query('SELECT id,status,start_date,end_date,created_at FROM events_base WHERE id=$1 AND organization_id=$2 AND deleted_at IS NULL LIMIT 1', [eventId, organizationId]),
    client.query("SELECT id,name,route_id,status,tracker_mode FROM vehicles WHERE organization_id=$1 AND event_id=$2 AND archived_at IS NULL", [organizationId, eventId]),
    client.query('SELECT vehicle_id,starts_at,ends_at FROM vehicle_tracker_assignments WHERE organization_id=$1 AND event_id=$2 ORDER BY starts_at', [organizationId, eventId]),
    client.query("SELECT type,source_entity_id,occurred_at,metadata FROM operational_events WHERE organization_id=$1 AND event_id=$2 AND type IN ('VEHICLE_ONLINE','VEHICLE_OFFLINE') ORDER BY occurred_at", [organizationId, eventId]),
    client.query('SELECT vehicle_id,started_at,ended_at FROM vehicle_stops WHERE organization_id=$1 AND event_id=$2', [organizationId, eventId]),
    client.query("SELECT source_entity_id AS vehicle_id,type,occurred_at,metadata FROM operational_events WHERE organization_id=$1 AND event_id=$2 AND type IN ('VEHICLE_ROUTE_DEVIATED','VEHICLE_ROUTE_RECOVERED','VEHICLE_CHECKPOINT_REACHED','VEHICLE_DESTINATION_REACHED') ORDER BY occurred_at", [organizationId, eventId]),
  ]);
  return { event: event.rows[0], vehicles: vehicles.rows, assignments: assignments.rows, operationalEvents: events.rows, stops: stops.rows, deviations: deviations.rows };
}
const getVehicleAnalytics = ({ organizationId, eventId, now = new Date() }) => db.withTenantTransaction(organizationId, async (client) => { const data = await loadVehicleAnalyticsInputs(client, organizationId, eventId); return data.event ? calculateVehicleAnalytics({ ...data, now }) : null; });
module.exports = { calculateVehicleAnalytics, loadVehicleAnalyticsInputs, getVehicleAnalytics };
