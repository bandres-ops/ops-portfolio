const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

const TRACKING_HEALTH = Object.freeze({ NOT_CONFIGURED: 'NOT_CONFIGURED', READY: 'READY', LIVE: 'LIVE', STALE: 'STALE' });
const LIVE_WINDOW_MS = 2 * 60 * 1000;

function trackingHealth({ trackerMode, trackerStaffId, timestamp, vehicleStatus = 'ACTIVE' }, now = Date.now()) {
  if (trackerMode !== 'STAFF_PHONE' || !trackerStaffId) return TRACKING_HEALTH.NOT_CONFIGURED;
  if (!timestamp) return TRACKING_HEALTH.READY;
  const capturedAt = new Date(timestamp).getTime();
  if (!Number.isFinite(capturedAt)) return TRACKING_HEALTH.READY;
  return now - capturedAt <= LIVE_WINDOW_MS && capturedAt <= now + 30 * 1000 ? 'LIVE' : 'STALE';
}

const position = (row) => {
  let state = row.state_tracker_staff_id === row.tracker_staff_id && row.tracking_status ? row.tracking_status : trackingHealth(row);
  if (state === 'LIVE' && row.location_timestamp && Date.now() - new Date(row.location_timestamp).getTime() > LIVE_WINDOW_MS) state = 'OFFLINE';
  return {
    state,
    movement: row.state_tracker_staff_id === row.tracker_staff_id && row.movement_status ? { status: row.movement_status, since: row.movement_since || null, activeStopId: row.active_stop_id || null } : { status: state === 'LIVE' ? 'MOVING' : 'UNKNOWN', since: null, activeStopId: null },
    lastSeen: row.location_timestamp || null,
    position: row.latitude == null || row.longitude == null ? null : {
      lat: Number(row.latitude),
      lng: Number(row.longitude),
      accuracy: row.accuracy == null ? null : Number(row.accuracy),
      capturedAt: row.location_timestamp,
      lastSeen: row.location_timestamp,
      state,
    },
  };
};

const serialize = (row) => ({
  id: row.id,
  name: row.name,
  type: row.type,
  identifier: row.identifier,
  status: row.status,
  responsibleStaff: row.responsible_staff_id ? { id: row.responsible_staff_id, displayName: row.responsible_staff_name } : null,
  tracker: { mode: row.tracker_mode, staff: row.tracker_staff_id ? { id: row.tracker_staff_id, displayName: row.tracker_staff_name } : null },
  route: row.route_id ? { id: row.route_id, name: row.route_name, status: row.route_status } : null,
  tracking: { ...position(row), routeDeviation: row.deviation_state ? { state: row.deviation_state, distanceMeters: row.deviation_distance_meters == null ? null : Math.round(Number(row.deviation_distance_meters)), occurrenceId: row.deviation_occurrence_id || null } : null },
});

const query = `
  SELECT v.id, v.name, v.type, v.identifier, v.status, v.tracker_mode, v.tracker_staff_id,
    v.responsible_staff_id, rs.full_name AS responsible_staff_name,
    ts.full_name AS tracker_staff_name, v.route_id, r.name AS route_name, r.status AS route_status,
    vts.tracker_staff_id AS state_tracker_staff_id, vts.tracking_status, vts.movement_status, vts.movement_since, vts.active_stop_id,
    vds.state AS deviation_state, vds.last_distance_meters AS deviation_distance_meters, vds.occurrence_id AS deviation_occurrence_id,
    loc.latitude, loc.longitude, loc.accuracy, loc.timestamp AS location_timestamp
  FROM vehicles v
  LEFT JOIN staff rs ON rs.id = v.responsible_staff_id AND rs.organization_id = v.organization_id
  LEFT JOIN staff ts ON ts.id = v.tracker_staff_id AND ts.organization_id = v.organization_id
  LEFT JOIN routes r ON r.id = v.route_id AND r.organization_id = v.organization_id AND r.event_id = v.event_id
  LEFT JOIN vehicle_tracker_assignments vta ON vta.vehicle_id = v.id
    AND vta.organization_id = v.organization_id AND vta.event_id = v.event_id AND vta.ends_at IS NULL
  LEFT JOIN vehicle_tracking_state vts ON vts.vehicle_id = v.id AND vts.organization_id = v.organization_id AND vts.event_id = v.event_id
  LEFT JOIN vehicle_route_deviation_state vds ON vds.vehicle_id = v.id AND vds.organization_id = v.organization_id AND vds.event_id = v.event_id AND vds.route_id = v.route_id
  LEFT JOIN LATERAL (
    SELECT sl.latitude, sl.longitude, sl.accuracy, sl.timestamp
    FROM staff_locations sl
    WHERE sl.organization_id = v.organization_id
      AND sl.event_id = v.event_id
      AND sl.staff_id = v.tracker_staff_id
      AND (vta.starts_at IS NULL OR sl.timestamp >= vta.starts_at)
    ORDER BY sl.timestamp DESC, sl.id DESC
    LIMIT 1
  ) loc ON v.tracker_mode = 'STAFF_PHONE' AND v.tracker_staff_id IS NOT NULL
`;

async function getVehiclePositions({ organizationId, eventId, vehicleId = null, trackerStaffId = null }) {
  return db.withTenantTransaction(organizationId, async (client) => {
    const params = [organizationId, eventId];
    const conditions = ['v.organization_id = $1', 'v.event_id = $2', 'v.archived_at IS NULL'];
    if (vehicleId) { params.push(vehicleId); conditions.push(`v.id = $${params.length}`); }
    if (trackerStaffId) { params.push(trackerStaffId); conditions.push(`v.tracker_mode = 'STAFF_PHONE' AND v.tracker_staff_id = $${params.length} AND v.status = 'ACTIVE'`); }
    const result = await client.query(`${query} WHERE ${conditions.join(' AND ')} ORDER BY v.created_at ASC`, params);
    if (vehicleId && !result.rows[0]) throw new AppError('Vehículo no encontrado.', 404, 'NOT_FOUND');
    return { items: result.rows.map(serialize) };
  });
}

async function getVehiclePositionsForStaff({ organizationId, eventId, staffId }) {
  const result = await getVehiclePositions({ organizationId, eventId, trackerStaffId: staffId });
  return result.items;
}

module.exports = { TRACKING_HEALTH, LIVE_WINDOW_MS, trackingHealth, getVehiclePositions, getVehiclePositionsForStaff };
