const db = require('../config/database');
const { resolveOperationalWindow } = require('./operationalAnalyticsWindow');
const { durationSeconds, boundedRatio, reconstructStateIntervals } = require('./operationalAnalyticsMath');
const { expectedWindowForStaff } = require('./staffOperationalAnalyticsService');

const buildGpsMetric = ({ staff, tracking, transitions = [], window }) => {
  const staffWindow = expectedWindowForStaff({ staff, window });
  if (!staffWindow || !tracking) return null;
  const expectedSeconds = durationSeconds([staffWindow]);
  const availableIntervals = reconstructStateIntervals({ transitions, state: 'AVAILABLE', openState: 'UNKNOWN', start: staffWindow[0], end: staffWindow[1] });
  const unavailableIntervals = reconstructStateIntervals({ transitions, state: 'UNAVAILABLE', openState: 'UNKNOWN', start: staffWindow[0], end: staffWindow[1] });
  const gpsAvailableSeconds = durationSeconds(availableIntervals);
  const gpsLossSeconds = durationSeconds(unavailableIntervals);
  const lossCount = unavailableIntervals.length;
  const restoreCount = transitions.filter((item) => String(item.state || '').toUpperCase() === 'AVAILABLE').length;
  return {
    staffId: staff.id,
    displayName: staff.full_name || staff.display_name || 'Staff',
    expectedSeconds,
    availableSeconds: gpsAvailableSeconds,
    unavailableSeconds: Math.max(0, expectedSeconds - gpsAvailableSeconds),
    gpsUptimeRatio: boundedRatio(gpsAvailableSeconds, expectedSeconds),
    gpsLossCount: lossCount,
    gpsLossSeconds,
    gpsRestorationCount: restoreCount,
    averageLossSeconds: lossCount ? gpsLossSeconds / lossCount : null,
    longestLossSeconds: unavailableIntervals.length ? Math.max(...unavailableIntervals.map(([start, end]) => (end - start) / 1000)) : null,
    lossDurations: unavailableIntervals.map(([start, end]) => (end - start) / 1000),
    dataQuality: transitions.length ? 'COMPLETE' : 'INSUFFICIENT_HISTORY',
  };
};

const aggregateGpsMetrics = (staff = [], window) => {
  const expectedSeconds = staff.reduce((sum, item) => sum + item.expectedSeconds, 0);
  const availableSeconds = staff.reduce((sum, item) => sum + item.availableSeconds, 0);
  const lossSeconds = staff.reduce((sum, item) => sum + item.gpsLossSeconds, 0);
  const lossCounts = staff.reduce((sum, item) => sum + item.gpsLossCount, 0);
  const lossDurations = staff.flatMap((item) => item.lossDurations || []);
  const qualityStatus = staff.length && staff.every((item) => item.dataQuality === 'COMPLETE') ? 'COMPLETE' : 'PARTIAL';
  return {
    staffWithExpectedGps: staff.length,
    staffWithZeroGps: staff.filter((item) => item.expectedSeconds > 0 && item.availableSeconds === 0).length,
    gpsExpectedSeconds: expectedSeconds,
    gpsAvailableSeconds: availableSeconds,
    gpsUnavailableSeconds: Math.max(0, expectedSeconds - availableSeconds),
    gpsUptimeRatio: boundedRatio(availableSeconds, expectedSeconds),
    gpsLossCount: lossCounts,
    gpsLossSeconds: lossSeconds,
    averageLossSeconds: lossCounts ? lossSeconds / lossCounts : null,
    longestLossSeconds: lossDurations.length ? Math.max(...lossDurations) : null,
    metricVersion: 'v1',
    qualityStatus,
    warnings: qualityStatus === 'COMPLETE' ? [] : [{ code: 'INSUFFICIENT_INITIAL_STATE', message: 'El historial de disponibilidad GPS no está completo para todo el staff esperado.' }],
    window: { start: window.start.toISOString(), end: window.end.toISOString(), status: window.status },
  };
};

const loadGpsAnalyticsInputs = async (client, organizationId, eventId) => {
  const [eventResult, staffResult, stateResult, transitionsResult] = await Promise.all([
    client.query('SELECT id, status, start_date, end_date, created_at FROM events_base WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1', [eventId, organizationId]),
    client.query('SELECT id, full_name, role, status, created_at FROM staff WHERE organization_id = $1 AND event_id = $2 ORDER BY created_at ASC', [organizationId, eventId]),
    client.query('SELECT staff_id, last_location_at, tracking_active, lost_at, restored_at FROM staff_tracking_state WHERE organization_id = $1 AND event_id = $2', [organizationId, eventId]),
    client.query(`SELECT actor_staff_id AS staff_id, type, occurred_at AS at,
                    CASE WHEN type IN ('STAFF_GPS_RESTORED', 'GPS_RESTORED') THEN 'AVAILABLE' ELSE 'UNAVAILABLE' END AS state
                  FROM operational_events
                 WHERE organization_id = $1 AND event_id = $2
                   AND type IN ('STAFF_GPS_LOST', 'STAFF_GPS_RESTORED', 'GPS_LOST', 'GPS_RESTORED')
                 ORDER BY occurred_at ASC, id ASC`, [organizationId, eventId]),
  ]);
  return { event: eventResult.rows[0], staff: staffResult.rows, tracking: stateResult.rows, transitions: transitionsResult.rows };
};

const calculateGpsAnalytics = ({ event, staff = [], tracking = [], transitions = [], now = new Date() }) => {
  const window = resolveOperationalWindow({ event, now });
  if (!window) return null;
  const stateByStaff = new Map(tracking.map((row) => [String(row.staff_id), row]));
  const transitionByStaff = new Map();
  for (const transition of transitions) {
    const key = String(transition.staff_id);
    if (!transitionByStaff.has(key)) transitionByStaff.set(key, []);
    transitionByStaff.get(key).push({ at: transition.at, state: transition.state });
  }
  const metrics = staff.map((member) => buildGpsMetric({ staff: member, tracking: stateByStaff.get(String(member.id)), transitions: transitionByStaff.get(String(member.id)) || [], window })).filter(Boolean);
  const summary = aggregateGpsMetrics(metrics, window);
  return { summary, staff: metrics.map(({ lossDurations, ...metric }) => metric), window };
};

const getGpsAnalytics = ({ organizationId, eventId, now = new Date() }) => db.withTenantTransaction(organizationId, async (client) => {
  const inputs = await loadGpsAnalyticsInputs(client, organizationId, eventId);
  if (!inputs.event) return null;
  return calculateGpsAnalytics({ ...inputs, now });
});

module.exports = { buildGpsMetric, aggregateGpsMetrics, calculateGpsAnalytics, loadGpsAnalyticsInputs, getGpsAnalytics };
