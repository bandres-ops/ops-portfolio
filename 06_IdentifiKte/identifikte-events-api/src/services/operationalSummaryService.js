const crypto = require('crypto');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { getStaffAnalytics } = require('./staffOperationalAnalyticsService');
const { getGpsAnalytics } = require('./staffGpsAnalyticsService');
const { getCheckpointAnalytics } = require('./checkpointOperationalAnalyticsService');
const { getRouteAnalytics } = require('./routeOperationalAnalyticsService');
const { getVehicleAnalytics } = require('./vehicleOperationalAnalyticsService');
const { getIncidentAnalytics } = require('./incidentOperationalAnalyticsService');
const { isEventEnded } = require('./eventCompletion');

const FINAL_STATUSES = new Set(['finished', 'completed', 'cancelled', 'archived']);
const SETTLEMENT_DELAY_SECONDS = Math.max(60, Number(process.env.OPERATIONAL_ANALYTICS_FINALIZATION_DELAY_SECONDS) || 600);
const METRIC_SPEC_VERSION = 'v1';
const isUpcomingEvent = (event, now = new Date()) => Boolean(
  event?.start_date
  && !Number.isNaN(new Date(event.start_date).getTime())
  && new Date(event.start_date) > now
);

const loadEvent = (organizationId, eventId) => db.withTenantTransaction(organizationId, (client) => client.query(
  `SELECT id, name, status, start_date AT TIME ZONE 'UTC' AS start_date,
          end_date AT TIME ZONE 'UTC' AS end_date, created_at,
          settings->>'timezone' AS event_timezone
     FROM events_base
    WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
    LIMIT 1`, [eventId, organizationId]
).then((result) => result.rows[0] || null));

const requireEvent = async (organizationId, eventId) => {
  const event = await loadEvent(organizationId, eventId);
  if (!event) throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
  return event;
};

const finalizationEligibility = (event, now = new Date()) => {
  const status = String(event?.status || '').toLowerCase();
  if (!FINAL_STATUSES.has(status) && !isEventEnded(event, now)) return { status: 'NOT_READY', reason: 'EVENT_NOT_FINISHED' };
  const end = event.end_date ? new Date(event.end_date) : null;
  if (end && !Number.isNaN(end.getTime()) && now.getTime() < end.getTime() + SETTLEMENT_DELAY_SECONDS * 1000) {
    return { status: 'READY_TO_FINALIZE', reason: 'SETTLEMENT_PERIOD_ACTIVE', availableAt: new Date(end.getTime() + SETTLEMENT_DELAY_SECONDS * 1000).toISOString() };
  }
  return { status: 'READY_TO_FINALIZE', reason: 'EVENT_FINISHED' };
};

const qualityFor = (section) => section?.dataQuality?.status || section?.qualityStatus || (section?.warnings?.length ? 'PARTIAL' : 'COMPLETE');
const overallQuality = (sections) => {
  const values = Object.values(sections).map(qualityFor).filter(Boolean);
  if (values.includes('INSUFFICIENT') || values.includes('INSUFFICIENT_HISTORY')) return 'INSUFFICIENT';
  if (values.includes('PARTIAL') || values.includes('NO_SCHEDULE') || values.includes('NO_EXPECTED_TRACKING')) return 'PARTIAL';
  return 'COMPLETE';
};

const safeStaff = (items = []) => items.map(({ staffId, displayName, role, expectedSeconds, onlineSeconds, offlineSeconds, availabilityRatio, onlineSessions, dataQuality }) => ({ staffId, displayName, role, expectedSeconds, onlineSeconds, offlineSeconds, availabilityRatio, onlineSessions, dataQuality }));
const safeCheckpoints = (items = []) => items.map(({ checkpointId, routeId, routeName, name, required, plannedAt, reachedAt, delaySeconds, classification, dataQuality }) => ({ checkpointId, routeId, routeName, name, required, plannedAt, reachedAt, delaySeconds, classification, dataQuality }));
const safeRoutes = (items = []) => items.map(({ routeId, name, progress, completed, requiredCheckpoints, completedCheckpoints, startedAt, completedAt, durationSeconds, timingStatus, dataQuality }) => ({ routeId, name, progress, completed, requiredCheckpoints, completedCheckpoints, startedAt, completedAt, durationSeconds, timingStatus, dataQuality }));
const safeVehicles = (items = []) => items.map(({ vehicleId, label, routeId, assignedWindowSeconds, onlineSeconds, offlineSeconds, uptimeRatio, offlineEpisodes, longestOfflineSeconds, stoppedEpisodes, stoppedSeconds, deviationCount, deviationSeconds, dataQuality }) => ({ vehicleId, label, routeId, assignedWindowSeconds, onlineSeconds, offlineSeconds, uptimeRatio, offlineEpisodes, longestOfflineSeconds, stoppedEpisodes, stoppedSeconds, deviationCount, deviationSeconds, dataQuality }));
const safeIncidents = (items = []) => items.map(({ incidentId, title, type, severity, status, createdAt, resolvedAt, resolutionSeconds, dataQuality }) => ({ incidentId, title, type, severity, status, createdAt, resolvedAt, resolutionSeconds, dataQuality }));

const buildSnapshotPayload = ({ event, sourceCutoffAt, staff, gps, checkpoints, routes, vehicles, incidents }) => {
  const sections = { staff: staff.summary, gps: gps.summary, checkpoints: checkpoints.summary, routes: routes.summary, vehicles: vehicles.summary, incidents: incidents.summary };
  return {
    event: { id: event.id, name: event.name, status: event.status },
    window: staff.window,
    metricSpecVersion: METRIC_SPEC_VERSION,
    sourceCutoffAt: sourceCutoffAt.toISOString(),
    summary: sections,
    details: {
      staff: safeStaff(staff.staff),
      checkpoints: safeCheckpoints(checkpoints.checkpoints),
      routes: safeRoutes(routes.routes),
      vehicles: safeVehicles(vehicles.vehicles),
      incidents: safeIncidents(incidents.incidents),
    },
  };
};

const calculateSnapshot = async ({ organizationId, eventId, event, sourceCutoffAt = new Date() }) => {
  const [staff, gps, checkpoints, routes, vehicles, incidents] = await Promise.all([
    getStaffAnalytics({ organizationId, eventId, now: sourceCutoffAt }),
    getGpsAnalytics({ organizationId, eventId, now: sourceCutoffAt }),
    getCheckpointAnalytics({ organizationId, eventId, now: sourceCutoffAt }),
    getRouteAnalytics({ organizationId, eventId, now: sourceCutoffAt }),
    getVehicleAnalytics({ organizationId, eventId, now: sourceCutoffAt }),
    getIncidentAnalytics({ organizationId, eventId, now: sourceCutoffAt }),
  ]);
  if ([staff, gps, checkpoints, routes, vehicles, incidents].some((section) => !section)) {
    throw new AppError('No se pudo construir el resumen operacional con datos consistentes', 422, 'ANALYTICS_WINDOW_UNAVAILABLE');
  }
  const payload = buildSnapshotPayload({ event, sourceCutoffAt, staff, gps, checkpoints, routes, vehicles, incidents });
  return { payload, qualityStatus: overallQuality(payload.summary), window: staff.window };
};

const getCurrentSnapshot = (organizationId, eventId, client = db) => client.query(
  `SELECT * FROM operational_analytics_snapshots
    WHERE organization_id = $1 AND event_id = $2 AND is_current = TRUE
    LIMIT 1`, [organizationId, eventId]
).then((result) => result.rows[0] || null);

const getSnapshotHistory = (organizationId, eventId, client = db) => client.query(
  `SELECT id, event_id, snapshot_version, metric_spec_version, status, is_current,
          window_start, window_end, event_timezone, generated_at, source_cutoff_at,
          quality_status, supersedes_snapshot_id, superseded_at, error_code, error_message
     FROM operational_analytics_snapshots
    WHERE organization_id = $1 AND event_id = $2
    ORDER BY snapshot_version DESC`, [organizationId, eventId]
).then((result) => result.rows);

const serializeSnapshot = (row) => row ? ({ id: row.id, eventId: row.event_id, version: row.snapshot_version, metricSpecVersion: row.metric_spec_version, status: row.status, isCurrent: row.is_current, window: { start: row.window_start, end: row.window_end }, eventTimezone: row.event_timezone, generatedAt: row.generated_at, sourceCutoffAt: row.source_cutoff_at, qualityStatus: row.quality_status, supersedesSnapshotId: row.supersedes_snapshot_id, supersededAt: row.superseded_at, errorCode: row.error_code, errorMessage: row.error_message, payload: row.payload || {} }) : null;

const status = async ({ organizationId, eventId, now = new Date() }) => {
  const event = await requireEvent(organizationId, eventId);
  const current = await db.withTenantTransaction(organizationId, (client) => getCurrentSnapshot(organizationId, eventId, client));
  const eligibility = finalizationEligibility(event, now);
  if (current?.status === 'FINALIZED') return { event, eligibility, status: 'FINALIZED', snapshot: serializeSnapshot(current) };
  if (current?.status === 'FINALIZING') return { event, eligibility, status: 'FINALIZING', snapshot: serializeSnapshot(current) };
  if (current?.status === 'FINALIZATION_FAILED') return { event, eligibility, status: 'FINALIZATION_FAILED', snapshot: serializeSnapshot(current) };
  return { event, eligibility, status: eligibility.status, snapshot: null };
};

const finalize = async ({ organizationId, eventId, actorId = null, reason = 'EVENT_FINISHED', recompute = false }) => {
  const event = await requireEvent(organizationId, eventId);
  const eligibility = finalizationEligibility(event);
  if (!recompute && eligibility.status !== 'READY_TO_FINALIZE') return { event, eligibility, status: eligibility.status, snapshot: null };
  if (!recompute && eligibility.reason === 'SETTLEMENT_PERIOD_ACTIVE') return { event, eligibility, status: eligibility.status, snapshot: null };
  const sourceCutoffAt = new Date();
  let claim;
  await db.withTenantTransaction(organizationId, async (client) => {
    // Serialize admin, scheduler, and retry finalizations for the same event.
    // Without this lock concurrent callers could both observe no current
    // snapshot and create duplicate FINALIZING rows.
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`operational-summary:${organizationId}:${eventId}`]);
    const current = await getCurrentSnapshot(organizationId, eventId, client);
    if (!recompute && current?.status === 'FINALIZED') { claim = current; return; }
    if (!recompute && current?.status === 'FINALIZING') {
      const ageMs = Date.now() - new Date(current.generated_at).getTime();
      if (ageMs < 15 * 60 * 1000) { claim = current; return; }
      await client.query("UPDATE operational_analytics_snapshots SET generated_at = NOW(), error_code = NULL, error_message = NULL WHERE id = $1", [current.id]);
      claim = await client.query('SELECT * FROM operational_analytics_snapshots WHERE id = $1', [current.id]).then((result) => result.rows[0]);
      return;
    }
    const maxResult = await client.query('SELECT COALESCE(MAX(snapshot_version), 0) AS version FROM operational_analytics_snapshots WHERE organization_id = $1 AND event_id = $2', [organizationId, eventId]);
    const version = Number(maxResult.rows[0].version) + 1;
    if (current) await client.query('UPDATE operational_analytics_snapshots SET is_current = FALSE, superseded_at = NOW() WHERE id = $1', [current.id]);
    const id = crypto.randomUUID();
    await client.query(`INSERT INTO operational_analytics_snapshots
      (id, organization_id, event_id, snapshot_version, metric_spec_version, status, is_current,
       window_start, window_end, event_timezone, generated_by_type, generated_by_id, source_cutoff_at,
       quality_status, coverage_metadata, payload, supersedes_snapshot_id)
      VALUES ($1, $2, $3, $4, $5, 'FINALIZING', TRUE, $6, $7, $8, $9, $10, $11, NULL, '{}'::jsonb, '{}'::jsonb, $12)`,
    [id, organizationId, eventId, version, METRIC_SPEC_VERSION, event.start_date || event.created_at, event.end_date || sourceCutoffAt, event.event_timezone || null, reason === 'EVENT_FINISHED' ? 'INTERNAL' : 'RECOMPUTE', actorId, sourceCutoffAt, current?.id || null]);
    claim = await client.query('SELECT * FROM operational_analytics_snapshots WHERE id = $1', [id]).then((result) => result.rows[0]);
  });
  if (!claim || claim.status === 'FINALIZED') return { event, eligibility, status: claim?.status || 'FINALIZED', snapshot: serializeSnapshot(claim) };
  try {
    const result = await calculateSnapshot({ organizationId, eventId, event, sourceCutoffAt });
    const finalized = await db.withTenantTransaction(organizationId, async (client) => client.query(`UPDATE operational_analytics_snapshots
         SET status = 'FINALIZED', quality_status = $2, window_start = $3, window_end = $4,
             source_cutoff_at = $5, payload = $6::jsonb
       WHERE id = $1 AND status = 'FINALIZING'
       RETURNING *`, [claim.id, result.qualityStatus, result.window.start, result.window.end, sourceCutoffAt, JSON.stringify(result.payload)]).then((response) => response.rows[0]));
    return { event, eligibility, status: 'FINALIZED', snapshot: serializeSnapshot(finalized) };
  } catch (error) {
    await db.withTenantTransaction(organizationId, (client) => client.query(`UPDATE operational_analytics_snapshots
      SET status = 'FINALIZATION_FAILED', error_code = $2, error_message = $3
      WHERE id = $1 AND status = 'FINALIZING'`, [claim.id, error.code || 'FINALIZATION_FAILED', String(error.message || 'Error de finalización').slice(0, 500)]));
    throw error;
  }
};

const getOperationalSummary = async ({ organizationId, eventId }) => {
  // Upcoming events have no analytics or snapshot state yet. Resolve the
  // event first so the normal preparation response does not depend on the
  // finalization storage path.
  const event = await requireEvent(organizationId, eventId);
  if (isUpcomingEvent(event)) {
    return {
      mode: 'LIVE',
      event,
      status: 'NOT_READY',
      live: {
        state: 'UPCOMING',
        event,
        message: 'Las métricas operativas estarán disponibles cuando comience la operación del evento.',
      },
    };
  }

  const snapshotStatus = await status({ organizationId, eventId });
  if (snapshotStatus.snapshot?.status === 'FINALIZED') return { mode: 'SNAPSHOT', ...snapshotStatus };
  if (['FINALIZING', 'FINALIZATION_FAILED'].includes(snapshotStatus.status)) return { mode: 'FINALIZATION', ...snapshotStatus };
  if (snapshotStatus.eligibility.status === 'READY_TO_FINALIZE') {
    return { mode: 'FINALIZATION', ...snapshotStatus, status: 'READY_TO_FINALIZE' };
  }
  const live = await calculateSnapshot({ organizationId, eventId, event: snapshotStatus.event, sourceCutoffAt: new Date() });
  return { mode: 'LIVE', ...snapshotStatus, live: { state: live.window.status, event: snapshotStatus.event, window: live.window, ...live.payload.summary } };
};

module.exports = { METRIC_SPEC_VERSION, SETTLEMENT_DELAY_SECONDS, finalizationEligibility, isUpcomingEvent, calculateSnapshot, getCurrentSnapshot, getSnapshotHistory, serializeSnapshot, status, finalize, getOperationalSummary };
