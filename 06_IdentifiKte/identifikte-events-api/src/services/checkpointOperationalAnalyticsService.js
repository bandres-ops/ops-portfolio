const db = require('../config/database');
const { resolveOperationalWindow } = require('./operationalAnalyticsWindow');
const { boundedRatio, classifyCheckpoint, checkpointDelaySeconds, average, median } = require('./operationalAnalyticsMath');

const valueOf = (item, ...keys) => keys.map((key) => item?.[key]).find((value) => value !== undefined && value !== null && value !== '');
const firstVisit = (visits, checkpointId) => visits
  .filter((visit) => String(visit.checkpoint_id ?? visit.checkpointId) === String(checkpointId))
  .sort((a, b) => new Date(a.entered_at ?? a.enteredAt) - new Date(b.entered_at ?? b.enteredAt))[0] || null;

const checkpointDefinition = (checkpoint, route, item) => ({
  checkpointId: String(valueOf(item, 'checkpointId', 'checkpoint_id') || checkpoint.id),
  routeId: route?.id || null,
  routeName: route?.name || null,
  name: checkpoint.name || 'Checkpoint',
  required: item.required !== false && checkpoint.required !== false && checkpoint.optional !== true,
  plannedAt: valueOf(item, 'plannedAt', 'planned_at', 'scheduledAt', 'scheduled_at')
    || valueOf(checkpoint, 'plannedAt', 'planned_at', 'scheduledAt', 'scheduled_at') || null,
});

const buildCheckpointMetric = ({ checkpoint, route, item = {}, visits = [], window, toleranceSeconds = 300, now = new Date() }) => {
  const definition = checkpointDefinition(checkpoint, route, item);
  const visit = firstVisit(visits, definition.checkpointId);
  const reachedAt = visit ? (visit.entered_at ?? visit.enteredAt) : null;
  const delaySeconds = checkpointDelaySeconds({ actualAt: reachedAt, plannedAt: definition.plannedAt });
  let classification = classifyCheckpoint({ actualAt: reachedAt, plannedAt: definition.plannedAt, toleranceSeconds });
  if (!reachedAt && definition.plannedAt) {
    const plannedMs = new Date(definition.plannedAt).getTime();
    const nowMs = new Date(now).getTime();
    classification = window.status === 'FINAL'
      ? 'NOT_REACHED'
      : plannedMs > nowMs + Math.abs(toleranceSeconds) * 1000 ? 'UPCOMING' : 'OVERDUE';
  }
  return {
    checkpointId: definition.checkpointId,
    checkpointInstanceId: `${definition.routeId || 'event'}:${definition.checkpointId}`,
    routeId: definition.routeId,
    routeName: definition.routeName,
    name: definition.name,
    required: definition.required,
    plannedAt: definition.plannedAt,
    reachedAt,
    delaySeconds,
    classification,
    dataQuality: definition.plannedAt ? (reachedAt ? 'COMPLETE' : 'PARTIAL') : 'NO_SCHEDULE',
  };
};

const calculateCheckpointSummary = (items, window) => {
  const required = items.filter((item) => item.required);
  const reachedRequired = required.filter((item) => item.reachedAt);
  const scheduledReached = items.filter((item) => item.reachedAt && item.plannedAt);
  const timingDelays = scheduledReached.map((item) => item.delaySeconds).filter(Number.isFinite);
  const lateDelays = scheduledReached.filter((item) => item.classification === 'LATE').map((item) => item.delaySeconds).filter(Number.isFinite);
  const scheduledRequired = required.filter((item) => item.plannedAt).length;
  return {
    requiredTotal: required.length,
    requiredReached: reachedRequired.length,
    requiredNotReached: required.filter((item) => !item.reachedAt).length,
    completionRatio: boundedRatio(reachedRequired.length, required.length),
    scheduledRequired,
    scheduleCoverageRatio: boundedRatio(scheduledRequired, required.length),
    scheduledReached: scheduledReached.length,
    earlyCount: items.filter((item) => item.classification === 'EARLY').length,
    onTimeCount: items.filter((item) => item.classification === 'ON_TIME').length,
    lateCount: items.filter((item) => item.classification === 'LATE').length,
    noScheduleCount: items.filter((item) => item.classification === 'NO_SCHEDULE').length,
    overdueCount: items.filter((item) => item.required && item.classification === 'OVERDUE').length,
    notReachedCount: items.filter((item) => item.required && item.classification === 'NOT_REACHED').length,
    onTimeRateReached: boundedRatio(items.filter((item) => item.classification === 'ON_TIME').length, scheduledReached.length),
    lateRateReached: boundedRatio(items.filter((item) => item.classification === 'LATE').length, scheduledReached.length),
    earlyRateReached: boundedRatio(items.filter((item) => item.classification === 'EARLY').length, scheduledReached.length),
    averageArrivalOffsetSeconds: average(timingDelays),
    medianArrivalOffsetSeconds: median(timingDelays),
    averageLateDelaySeconds: average(lateDelays),
    medianLateDelaySeconds: median(lateDelays),
    metricVersion: 'v1',
    qualityStatus: scheduledRequired === 0 ? 'PARTIAL' : 'COMPLETE',
    warnings: scheduledRequired === 0 ? [{ code: 'NO_SCHEDULED_CHECKPOINTS', message: 'No hay horarios de checkpoints suficientes para medir puntualidad.' }] : [],
    window: { start: window.start.toISOString(), end: window.end.toISOString(), status: window.status },
  };
};

const calculateCheckpointAnalytics = ({ event, checkpoints = [], routes = [], visits = [], now = new Date(), toleranceSeconds = 300 }) => {
  const window = resolveOperationalWindow({ event, now });
  if (!window) return null;
  const checkpointById = new Map(checkpoints.map((checkpoint) => [String(checkpoint.id), checkpoint]));
  const items = [];
  if (routes.length) {
    for (const route of routes) {
      for (const item of (route.checkpoint_items || route.checkpointItems || [])) {
        const checkpoint = checkpointById.get(String(valueOf(item, 'checkpointId', 'checkpoint_id')));
        if (checkpoint) items.push(buildCheckpointMetric({ checkpoint, route, item, visits, window, toleranceSeconds, now }));
      }
    }
  } else {
    for (const checkpoint of checkpoints) items.push(buildCheckpointMetric({ checkpoint, visits, window, toleranceSeconds, now }));
  }
  return { summary: calculateCheckpointSummary(items, window), checkpoints: items, window };
};

const loadCheckpointAnalyticsInputs = async (client, organizationId, eventId) => {
  const [eventResult, checkpointResult, routeResult, visitsResult] = await Promise.all([
    client.query('SELECT id, status, start_date, end_date, created_at, settings FROM events_base WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1', [eventId, organizationId]),
    client.query("SELECT COALESCE(settings->'checkpoints', '[]'::jsonb) AS checkpoints FROM events_base WHERE id = $1 AND organization_id = $2 LIMIT 1", [eventId, organizationId]),
    client.query(`SELECT r.id, r.name,
                    COALESCE(jsonb_agg(jsonb_build_object('checkpointId', rc.checkpoint_id, 'sequence', rc.sequence) ORDER BY rc.sequence) FILTER (WHERE rc.route_id IS NOT NULL), '[]'::jsonb) AS checkpoint_items
                  FROM routes r LEFT JOIN route_checkpoints rc ON rc.route_id = r.id
                 WHERE r.organization_id = $1 AND r.event_id = $2 AND r.status <> 'CANCELLED'
                 GROUP BY r.id, r.name ORDER BY r.name ASC`, [organizationId, eventId]),
    client.query(`SELECT checkpoint_id, MIN(entered_at) AS entered_at
                    FROM checkpoint_visits
                   WHERE organization_id = $1 AND event_id = $2
                   GROUP BY checkpoint_id`, [organizationId, eventId]),
  ]);
  return {
    event: eventResult.rows[0],
    checkpoints: checkpointResult.rows[0]?.checkpoints || [],
    routes: routeResult.rows,
    visits: visitsResult.rows,
  };
};

const getCheckpointAnalytics = ({ organizationId, eventId, now = new Date() }) => db.withTenantTransaction(organizationId, async (client) => {
  const inputs = await loadCheckpointAnalyticsInputs(client, organizationId, eventId);
  if (!inputs.event) return null;
  return calculateCheckpointAnalytics({ ...inputs, now });
});

module.exports = { checkpointDefinition, buildCheckpointMetric, calculateCheckpointSummary, calculateCheckpointAnalytics, loadCheckpointAnalyticsInputs, getCheckpointAnalytics };
