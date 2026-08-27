const db = require('../config/database');
const { resolveOperationalWindow } = require('./operationalAnalyticsWindow');
const { durationSeconds, boundedRatio, reconstructStateIntervals, sweepConcurrentIntervals } = require('./operationalAnalyticsMath');

const dateOr = (value, fallback) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : fallback;
};

const expectedWindowForStaff = ({ staff, window }) => {
  const start = dateOr(staff.assignment_started_at || staff.effective_start_at || staff.created_at, window.start);
  const end = dateOr(staff.assignment_ended_at || staff.effective_end_at || staff.removed_at, window.end);
  const boundedStart = new Date(Math.max(start.getTime(), window.start.getTime()));
  const boundedEnd = new Date(Math.min(end.getTime(), window.end.getTime()));
  return boundedEnd > boundedStart ? [boundedStart, boundedEnd] : null;
};

const buildStaffMetric = ({ staff, transitions = [], window }) => {
  const expectedWindow = expectedWindowForStaff({ staff, window });
  if (!expectedWindow) return null;
  const onlineIntervals = reconstructStateIntervals({ transitions, state: 'ONLINE', openState: 'UNKNOWN', start: expectedWindow[0], end: expectedWindow[1] });
  const expectedSeconds = durationSeconds([expectedWindow]);
  const onlineSeconds = durationSeconds(onlineIntervals);
  const offlineSeconds = Math.max(0, expectedSeconds - onlineSeconds);
  return {
    staffId: staff.id,
    displayName: staff.full_name || staff.display_name || 'Staff',
    role: staff.role || null,
    expectedSeconds,
    onlineSeconds,
    offlineSeconds,
    availabilityRatio: boundedRatio(onlineSeconds, expectedSeconds),
    onlineSessions: onlineIntervals.length,
    dataQuality: transitions.length ? 'COMPLETE' : 'INSUFFICIENT_HISTORY',
  };
};

const aggregateStaffMetrics = (staff = [], window) => {
  const expectedSeconds = staff.reduce((sum, item) => sum + item.expectedSeconds, 0);
  const onlineSeconds = staff.reduce((sum, item) => sum + item.onlineSeconds, 0);
  const intervals = staff.flatMap((item) => item.onlineIntervals || []);
  const concurrency = sweepConcurrentIntervals(intervals);
  const qualityStatus = staff.length && staff.every((item) => item.dataQuality === 'COMPLETE') ? 'COMPLETE' : 'PARTIAL';
  return {
    staffCountExpected: staff.length,
    staffCountWithActivity: staff.filter((item) => item.onlineSeconds > 0).length,
    onlineSeconds,
    expectedSeconds,
    offlineSeconds: Math.max(0, expectedSeconds - onlineSeconds),
    availabilityRatio: boundedRatio(onlineSeconds, expectedSeconds),
    averageConcurrentStaff: concurrency.average,
    peakConcurrentStaff: concurrency.peak || 0,
    qualityStatus,
    warnings: qualityStatus === 'COMPLETE' ? [] : [{ code: 'INSUFFICIENT_INITIAL_STATE', message: 'El historial de presencia no está completo para todo el staff esperado.' }],
    metricVersion: 'v1',
    window: { start: window.start.toISOString(), end: window.end.toISOString(), status: window.status },
  };
};

const loadStaffAnalyticsInputs = async (client, organizationId, eventId) => {
  const [eventResult, staffResult, transitionsResult] = await Promise.all([
    client.query('SELECT id, status, start_date, end_date, created_at FROM events_base WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1', [eventId, organizationId]),
    client.query('SELECT id, full_name, role, status, created_at FROM staff WHERE organization_id = $1 AND event_id = $2 ORDER BY created_at ASC', [organizationId, eventId]),
    client.query(`SELECT actor_staff_id AS staff_id, type, occurred_at AS at,
                    CASE WHEN type = 'STAFF_ONLINE' THEN 'ONLINE' ELSE 'OFFLINE' END AS state
                  FROM operational_events
                 WHERE organization_id = $1 AND event_id = $2
                   AND type IN ('STAFF_ONLINE', 'STAFF_OFFLINE')
                 ORDER BY occurred_at ASC, id ASC`, [organizationId, eventId]),
  ]);
  return { event: eventResult.rows[0], staff: staffResult.rows, transitions: transitionsResult.rows };
};

const calculateStaffAnalytics = ({ event, staff = [], transitions = [], now = new Date() }) => {
  const window = resolveOperationalWindow({ event, now });
  if (!window) return null;
  const byStaff = new Map();
  for (const transition of transitions) {
    const key = String(transition.staff_id);
    if (!byStaff.has(key)) byStaff.set(key, []);
    byStaff.get(key).push({ at: transition.at, state: transition.state || (transition.type === 'STAFF_ONLINE' ? 'ONLINE' : 'OFFLINE') });
  }
  const metrics = staff.map((member) => {
    const metric = buildStaffMetric({ staff: member, transitions: byStaff.get(String(member.id)) || [], window });
    if (metric) metric.onlineIntervals = reconstructStateIntervals({ transitions: byStaff.get(String(member.id)) || [], state: 'ONLINE', openState: 'UNKNOWN', start: expectedWindowForStaff({ staff: member, window })[0], end: expectedWindowForStaff({ staff: member, window })[1] });
    return metric;
  }).filter(Boolean);
  const summary = aggregateStaffMetrics(metrics, window);
  return { summary, staff: metrics.map(({ onlineIntervals, ...metric }) => metric), window };
};

const getStaffAnalytics = ({ organizationId, eventId, now = new Date() }) => db.withTenantTransaction(organizationId, async (client) => {
  const inputs = await loadStaffAnalyticsInputs(client, organizationId, eventId);
  if (!inputs.event) return null;
  return calculateStaffAnalytics({ ...inputs, now });
});

module.exports = { expectedWindowForStaff, buildStaffMetric, aggregateStaffMetrics, calculateStaffAnalytics, loadStaffAnalyticsInputs, getStaffAnalytics };
