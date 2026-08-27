const db = require('../config/database');
const { resolveOperationalWindow } = require('./operationalAnalyticsWindow');
const { boundedRatio, resolutionSeconds, average, median, percentile } = require('./operationalAnalyticsMath');
const SEVERITIES = Object.freeze(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
const isInWindow = (value, window) => { const time = new Date(value).getTime(); return Number.isFinite(time) && time >= window.start.getTime() && time <= window.end.getTime(); };

function calculateIncidentAnalytics({ event, incidents = [], severityEvents = [], now = new Date() }) {
  const window = resolveOperationalWindow({ event, now }); if (!window) return null;
  const population = incidents.filter((incident) => isInWindow(incident.created_at, window));
  const durations = population.map((incident) => resolutionSeconds({ createdAt: incident.created_at, resolvedAt: incident.resolved_at })).filter(Number.isFinite);
  const bySeverity = Object.fromEntries(SEVERITIES.map((severity) => [severity, population.filter((incident) => incident.severity === severity).length]));
  const byStatus = Object.fromEntries([...new Set(population.map((incident) => incident.status))].map((status) => [status, population.filter((incident) => incident.status === status).length]));
  const criticalEver = population.filter((incident) => incident.severity === 'CRITICAL' || severityEvents.some((eventItem) => String(eventItem.source_entity_id) === String(incident.id) && eventItem.metadata?.newSeverity === 'CRITICAL')).length;
  const rows = population.map((incident) => ({ incidentId: incident.id, severity: incident.severity, status: incident.status, createdAt: incident.created_at, resolvedAt: incident.resolved_at || null, resolutionSeconds: resolutionSeconds({ createdAt: incident.created_at, resolvedAt: incident.resolved_at }) }));
  return { metricVersion: 'v1', window: { start: window.start.toISOString(), end: window.end.toISOString(), status: window.status }, incidents: rows, summary: { total: population.length, resolved: population.filter((incident) => incident.status === 'RESOLVED').length, unresolved: population.filter((incident) => !['RESOLVED','CANCELLED'].includes(incident.status)).length, resolutionRatio: boundedRatio(population.filter((incident) => incident.status === 'RESOLVED').length, population.length), bySeverity, byStatus, critical: criticalEver, averageResolutionSeconds: average(durations), medianResolutionSeconds: median(durations), p90ResolutionSeconds: percentile(durations, 0.9), dataQuality: { status: population.every((incident) => incident.resolved_at || incident.status !== 'RESOLVED') ? 'COMPLETE' : 'PARTIAL', warnings: severityEvents.length ? [] : ['MISSING_SEVERITY_HISTORY'] } } };
}
async function loadIncidentAnalyticsInputs(client, organizationId, eventId) {
  const [event, incidents, severityEvents] = await Promise.all([
    client.query('SELECT id,status,start_date,end_date,created_at FROM events_base WHERE id=$1 AND organization_id=$2 AND deleted_at IS NULL LIMIT 1', [eventId, organizationId]),
    client.query('SELECT id,severity,status,created_at,resolved_at FROM incidents WHERE organization_id=$1 AND event_id=$2 ORDER BY created_at', [organizationId, eventId]),
    client.query("SELECT source_entity_id,metadata,occurred_at FROM operational_events WHERE organization_id=$1 AND event_id=$2 AND type='INCIDENT_SEVERITY_CHANGED' ORDER BY occurred_at", [organizationId, eventId]),
  ]); return { event: event.rows[0], incidents: incidents.rows, severityEvents: severityEvents.rows };
}
const getIncidentAnalytics = ({ organizationId, eventId, now = new Date() }) => db.withTenantTransaction(organizationId, async (client) => { const data = await loadIncidentAnalyticsInputs(client, organizationId, eventId); return data.event ? calculateIncidentAnalytics({ ...data, now }) : null; });
module.exports = { SEVERITIES, calculateIncidentAnalytics, loadIncidentAnalyticsInputs, getIncidentAnalytics };
