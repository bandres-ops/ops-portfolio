const db = require('../config/database');
const { resolveOperationalWindow } = require('./operationalAnalyticsWindow');
const { boundedRatio, durationSeconds, average } = require('./operationalAnalyticsMath');

const at = (value) => value ? new Date(value) : null;
const eventFor = (events, type, routeId) => events.filter((event) => event.type === type && String(event.source_entity_id || '') === String(routeId)).sort((a, b) => at(a.occurred_at) - at(b.occurred_at))[0] || null;
const checkpointIds = (route) => (Array.isArray(route.checkpoint_items) ? route.checkpoint_items : []).filter((item) => item.required !== false && item.optional !== true).map((item) => String(item.checkpoint_id || item.checkpointId));

function calculateRouteAnalytics({ event, routes = [], visits = [], operationalEvents = [], now = new Date() }) {
  const window = resolveOperationalWindow({ event, now });
  if (!window) return null;
  const reached = new Map(visits.map((visit) => [String(visit.checkpoint_id), visit.entered_at]));
  const items = routes.filter((route) => ['ACTIVE', 'COMPLETED'].includes(String(route.status).toUpperCase())).map((route) => {
    const required = checkpointIds(route);
    const completedRequired = required.filter((id) => reached.has(id)).length;
    const started = eventFor(operationalEvents, 'ROUTE_ACTIVATED', route.id);
    const completed = eventFor(operationalEvents, 'ROUTE_COMPLETED', route.id);
    const startedAt = started?.occurred_at || null;
    const completedAt = completed?.occurred_at || null;
    const isCompleted = String(route.status).toUpperCase() === 'COMPLETED' || Boolean(completed);
    const duration = isCompleted && startedAt && completedAt ? Math.max(0, (at(completedAt) - at(startedAt)) / 1000) : null;
    const plannedEnd = route.planned_end_at || route.plannedEndAt || null;
    const timingStatus = isCompleted ? (plannedEnd ? (at(completedAt) <= at(plannedEnd) ? 'ON_TIME_OR_EARLY' : 'LATE') : 'NO_SCHEDULE') : (plannedEnd && at(plannedEnd) < window.end ? 'OVERDUE' : 'IN_PROGRESS');
    return { routeId: route.id, name: route.name, progress: boundedRatio(completedRequired, required.length), completed: isCompleted, requiredCheckpoints: required.length, completedCheckpoints: completedRequired, startedAt, completedAt, durationSeconds: duration, timingStatus, dataQuality: { status: required.length ? 'COMPLETE' : 'NO_REQUIRED_CHECKPOINTS', warnings: required.length ? [] : ['NO_REQUIRED_CHECKPOINTS'] } };
  });
  const requiredTotal = items.reduce((sum, item) => sum + item.requiredCheckpoints, 0);
  const completedTotal = items.reduce((sum, item) => sum + item.completedCheckpoints, 0);
  const durations = items.map((item) => item.durationSeconds).filter(Number.isFinite);
  return { metricVersion: 'v1', window: { start: window.start.toISOString(), end: window.end.toISOString(), status: window.status }, routes: items, summary: { total: items.length, completed: items.filter((item) => item.completed).length, completionRatio: boundedRatio(items.filter((item) => item.completed).length, items.length), checkpointWeightedProgress: boundedRatio(completedTotal, requiredTotal), requiredCheckpoints: requiredTotal, completedCheckpoints: completedTotal, averageDurationSeconds: average(durations), dataQuality: { status: items.length ? 'COMPLETE' : 'NOT_APPLICABLE', warnings: items.length ? [] : ['NO_RELEVANT_ROUTES'] } } };
}

async function loadRouteAnalyticsInputs(client, organizationId, eventId) {
  const [event, routes, visits, events] = await Promise.all([
    client.query('SELECT id,status,start_date,end_date,created_at FROM events_base WHERE id=$1 AND organization_id=$2 AND deleted_at IS NULL LIMIT 1', [eventId, organizationId]),
    client.query(`SELECT r.id,r.name,r.status,COALESCE(jsonb_agg(jsonb_build_object('checkpointId',rc.checkpoint_id,'required',true) ORDER BY rc.sequence) FILTER (WHERE rc.route_id IS NOT NULL),'[]'::jsonb) checkpoint_items FROM routes r LEFT JOIN route_checkpoints rc ON rc.route_id=r.id WHERE r.organization_id=$1 AND r.event_id=$2 GROUP BY r.id ORDER BY r.created_at`, [organizationId, eventId]),
    client.query('SELECT checkpoint_id,MIN(entered_at) entered_at FROM checkpoint_visits WHERE organization_id=$1 AND event_id=$2 GROUP BY checkpoint_id', [organizationId, eventId]),
    client.query("SELECT type,source_entity_id,occurred_at,metadata FROM operational_events WHERE organization_id=$1 AND event_id=$2 AND type IN ('ROUTE_ACTIVATED','ROUTE_COMPLETED') ORDER BY occurred_at", [organizationId, eventId]),
  ]);
  return { event: event.rows[0], routes: routes.rows, visits: visits.rows, operationalEvents: events.rows };
}
const getRouteAnalytics = ({ organizationId, eventId, now = new Date() }) => db.withTenantTransaction(organizationId, async (client) => { const data = await loadRouteAnalyticsInputs(client, organizationId, eventId); return data.event ? calculateRouteAnalytics({ ...data, now }) : null; });
module.exports = { calculateRouteAnalytics, loadRouteAnalyticsInputs, getRouteAnalytics };
