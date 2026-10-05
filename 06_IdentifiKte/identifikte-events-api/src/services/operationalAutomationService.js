const crypto = require('node:crypto');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { hasFeature } = require('./billing/featureEntitlementService');
const { emitAutomationTriggerInTransaction } = require('./automationTriggerService');
const { recordPresenceSignalInTransaction } = require('./staffPresenceService');

const checkpointReference = ({ visitId, staffId, checkpointId, checkpointName, enteredAt }) => JSON.stringify({
  kind: 'checkpoint', visitId, staffId, checkpointId, checkpointName, enteredAt,
});

const gpsReference = ({ occurrenceId, staffId, lastLocationAt, threshold }) => JSON.stringify({
  kind: 'gps_lost', occurrenceId, staffId, lastLocationAt, threshold,
});

const distanceBetweenMeters = (lat1, lon1, lat2, lon2) => {
  const radians = Math.PI / 180;
  const dLat = (lat2 - lat1) * radians;
  const dLon = (lon2 - lon1) * radians;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1 * radians) * Math.cos(lat2 * radians) * Math.sin(dLon / 2) ** 2;
  return 6371e3 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const shouldBeInsideCheckpoint = ({ distanceMeters, radiusMeters, wasInside, accuracyMeters }) => {
  if (!wasInside) return distanceMeters <= radiusMeters;
  const accuracy = Number.isFinite(Number(accuracyMeters)) && Number(accuracyMeters) > 0 ? Number(accuracyMeters) : 20;
  const exitBufferMeters = Math.min(25, Math.max(10, accuracy * 0.5));
  return distanceMeters <= radiusMeters + exitBufferMeters;
};

const getCheckpointTransitionsForLocation = async ({ organizationId, eventId, staffId, latitude, longitude, accuracy = null, timestamp }) => {
  const { checkpoints, states } = await db.withTenantTransaction(organizationId, async (client) => {
    const [eventResult, stateResult] = await Promise.all([
      client.query(`SELECT settings->'checkpoints' AS checkpoints FROM events_base WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL`, [eventId, organizationId]),
      client.query(`SELECT checkpoint_id, is_inside FROM staff_geofence_status WHERE staff_id = $1 AND event_id = $2`, [staffId, eventId]),
    ]);
    return {
      checkpoints: eventResult.rows[0]?.checkpoints || [],
      states: new Map(stateResult.rows.map((row) => [String(row.checkpoint_id), Boolean(row.is_inside)])),
    };
  });

  if (!Array.isArray(checkpoints)) return [];
  const transitions = [];

  for (const checkpoint of checkpoints) {
    const checkpointLat = Number(checkpoint.lat);
    const checkpointLng = Number(checkpoint.lng);
    if (!Number.isFinite(checkpointLat) || !Number.isFinite(checkpointLng)) continue;
    const wasInside = states.get(String(checkpoint.id)) || false;
    const radius = Number(checkpoint.radius) > 0 ? Number(checkpoint.radius) : 50;
    const distance = distanceBetweenMeters(latitude, longitude, checkpointLat, checkpointLng);
    const isInside = shouldBeInsideCheckpoint({ distanceMeters: distance, radiusMeters: radius, wasInside, accuracyMeters: accuracy });
    if (isInside === wasInside) continue;

    const transition = await recordCheckpointTransition({
      organizationId, eventId, staffId, checkpoint, isInside, timestamp,
    });
    if (transition.changed) {
      transitions.push({
        eventId,
        type: transition.entered ? 'enter' : 'exit',
        checkpointId: String(checkpoint.id),
        checkpointName: checkpoint.name,
        staffId,
        staffName: transition.staffName || 'Staff',
        crossedAt: timestamp.toISOString(),
        operationalEventId: transition.operationalEventId,
        visitId: transition.visitId,
      });
    }
    states.set(String(checkpoint.id), isInside);
  }

  return transitions;
};

const recordValidStaffLocation = async ({ organizationId, eventId, staffId, latitude, longitude, accuracy, timestamp }) => db.withTenantTransaction(organizationId, async (client) => {
  const event = await client.query(`SELECT id, status FROM events_base WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL FOR SHARE`, [eventId, organizationId]);
  if (!event.rows[0] || ['cancelled', 'archived', 'finished'].includes(event.rows[0].status)) return { accepted: false };
  const staff = await client.query(`SELECT id FROM staff WHERE id = $1 AND event_id = $2 AND organization_id = $3 AND status = 'active' LIMIT 1`, [staffId, eventId, organizationId]);
  if (!staff.rows[0]) return { accepted: false };
  const presence = await recordPresenceSignalInTransaction({ client, organizationId, eventId, staffId, now: timestamp, source: 'location' });
  await client.query(`INSERT INTO staff_locations (staff_id, event_id, organization_id, latitude, longitude, accuracy, timestamp) VALUES ($1, $2, $3, $4, $5, $6, $7)`, [staffId, eventId, organizationId, latitude, longitude, accuracy, timestamp.toISOString()]);
  await client.query(`UPDATE staff SET last_active = $1, updated_at = NOW() WHERE id = $2`, [timestamp.toISOString(), staffId]);
  const previous = await client.query(`SELECT tracking_active, loss_occurrence_id FROM staff_tracking_state WHERE event_id = $1 AND staff_id = $2 FOR UPDATE`, [eventId, staffId]);
  await client.query(`
    INSERT INTO staff_tracking_state (organization_id, event_id, staff_id, last_location_at, tracking_active, lost_at, restored_at, loss_occurrence_id)
    VALUES ($1, $2, $3, $4, TRUE, NULL, NULL, NULL)
    ON CONFLICT (event_id, staff_id) DO UPDATE SET
      organization_id = EXCLUDED.organization_id, last_location_at = EXCLUDED.last_location_at,
      tracking_active = TRUE, restored_at = CASE WHEN staff_tracking_state.tracking_active = FALSE THEN EXCLUDED.last_location_at ELSE staff_tracking_state.restored_at END,
      updated_at = NOW()` , [organizationId, eventId, staffId, timestamp.toISOString()]);
  const restored = Boolean(previous.rows[0] && previous.rows[0].tracking_active === false);
  let operationalEventId = null;
  if (restored) {
    const restoredEvent = await client.query(`
      INSERT INTO operational_events (organization_id, event_id, type, actor_staff_id, source_entity_id, occurrence_key, occurred_at, metadata)
      VALUES ($1, $2, 'STAFF_GPS_RESTORED', $3, $3, $4, $5, $6::jsonb)
      ON CONFLICT (organization_id, occurrence_key) DO NOTHING
      RETURNING id`, [organizationId, eventId, staffId, `gps-restored:${previous.rows[0].loss_occurrence_id || crypto.randomUUID()}`, timestamp.toISOString(), JSON.stringify({ restoredAt: timestamp.toISOString() })]);
    operationalEventId = restoredEvent.rows[0]?.id || null;
    if (previous.rows[0].loss_occurrence_id) {
      const linkedAlerts = await client.query(`
        SELECT ia.id
          FROM internal_alerts ia
          JOIN automation_executions ae ON ae.id::text = ia.source_id
         WHERE ia.organization_id = $1 AND ia.event_id = $2
           AND ia.source_type = 'automation_operations'
           AND ia.status IN ('OPEN', 'ACKNOWLEDGED')
           AND ae.trigger_type = 'STAFF_GPS_LOST'
           AND ae.trigger_reference LIKE $3`, [organizationId, eventId, `%${previous.rows[0].loss_occurrence_id}%`]);
      for (const alert of linkedAlerts.rows) {
        await client.query(`UPDATE internal_alerts SET status = 'RESOLVED', resolved_at = COALESCE(resolved_at, NOW()), updated_at = NOW() WHERE id = $1 AND organization_id = $2 AND event_id = $3 AND status IN ('OPEN', 'ACKNOWLEDGED')`, [alert.id, organizationId, eventId]);
        await client.query(`
          INSERT INTO operational_events (organization_id, event_id, type, source_entity_id, occurrence_key, occurred_at, metadata)
          VALUES ($1, $2, 'ALERT_RESOLVED', $3, $4, $5, $6::jsonb)
          ON CONFLICT (organization_id, occurrence_key) DO NOTHING`, [organizationId, eventId, alert.id, `alert:${alert.id}:resolved:gps:${previous.rows[0].loss_occurrence_id}`, timestamp.toISOString(), JSON.stringify({ alertId: alert.id, reason: 'GPS_RESTORED' })]);
      }
    }
  }
  return { accepted: true, restored, operationalEventId, presenceChanged: presence.changed, presenceOperationalEventId: presence.operationalEventId };
});

const recordCheckpointTransition = async ({ organizationId, eventId, staffId, checkpoint, isInside, timestamp }) => db.withTenantTransaction(organizationId, async (client) => {
  const event = await client.query(`SELECT id, status, start_date, end_date, settings FROM events_base WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL FOR SHARE`, [eventId, organizationId]);
  if (!event.rows[0] || ['cancelled', 'archived', 'finished'].includes(event.rows[0].status)) return { changed: false };
  if ((event.rows[0].start_date && timestamp < new Date(event.rows[0].start_date)) || (event.rows[0].end_date && timestamp > new Date(event.rows[0].end_date))) return { changed: false };
  const configured = (event.rows[0].settings?.checkpoints || []).find((item) => String(item.id) === String(checkpoint.id));
  if (!configured) throw new AppError('El checkpoint no pertenece al evento', 400, 'CHECKPOINT_EVENT_MISMATCH');
  const staff = await client.query(`SELECT full_name FROM staff WHERE id = $1 AND event_id = $2 AND organization_id = $3 AND status = 'active' LIMIT 1`, [staffId, eventId, organizationId]);
  if (!staff.rows[0]) return { changed: false };
  const state = await client.query(`SELECT is_inside FROM staff_geofence_status WHERE staff_id = $1 AND event_id = $2 AND checkpoint_id = $3 FOR UPDATE`, [staffId, eventId, checkpoint.id]);
  const wasInside = Boolean(state.rows[0]?.is_inside);
  if (wasInside === isInside) return { changed: false };
  await client.query(`
    INSERT INTO staff_geofence_status (organization_id, staff_id, event_id, checkpoint_id, is_inside, updated_at)
    VALUES ($1, $2, $3, $4, $5, NOW())
    ON CONFLICT (staff_id, event_id, checkpoint_id) DO UPDATE SET is_inside = EXCLUDED.is_inside, updated_at = NOW()`, [organizationId, staffId, eventId, checkpoint.id, isInside]);
  if (!isInside) {
    await client.query(`UPDATE checkpoint_visits SET exited_at = $1 WHERE staff_id = $2 AND event_id = $3 AND checkpoint_id = $4 AND exited_at IS NULL`, [timestamp.toISOString(), staffId, eventId, checkpoint.id]);
    return { changed: true, entered: false };
  }
  const visit = await client.query(`
    INSERT INTO checkpoint_visits (organization_id, event_id, checkpoint_id, staff_id, entered_at)
    VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (staff_id, event_id, checkpoint_id) WHERE exited_at IS NULL DO NOTHING
    RETURNING id`, [organizationId, eventId, checkpoint.id, staffId, timestamp.toISOString()]);
  if (!visit.rows[0]) return { changed: true, entered: false };
  const visitId = visit.rows[0].id;
  const occurrenceKey = `checkpoint:${visitId}`;
  const operationalEvent = await client.query(`
    INSERT INTO operational_events (organization_id, event_id, type, actor_staff_id, checkpoint_id, source_entity_id, occurrence_key, occurred_at, metadata)
    VALUES ($1, $2, 'CHECKPOINT_REACHED', $3, $4, $5, $6, $7, $8::jsonb)
    ON CONFLICT (organization_id, occurrence_key) DO NOTHING
    RETURNING id`, [organizationId, eventId, staffId, checkpoint.id, visitId, occurrenceKey, timestamp.toISOString(), JSON.stringify({ checkpointName: checkpoint.name })]);
  const routeEvents = await client.query(`
    INSERT INTO operational_events (organization_id, event_id, type, actor_staff_id, checkpoint_id, source_entity_id, occurrence_key, occurred_at, metadata)
    SELECT $1, $2, 'ROUTE_CHECKPOINT_REACHED', $3, $4, rc.route_id,
           'route:' || rc.route_id || ':checkpoint:' || rc.checkpoint_id || ':reached', $5,
           jsonb_build_object('routeId', rc.route_id, 'checkpointName', $6::text, 'sequence', rc.sequence)
      FROM route_checkpoints rc
      JOIN routes r ON r.id = rc.route_id AND r.organization_id = $1 AND r.event_id = $2 AND r.status IN ('ACTIVE', 'COMPLETED')
     WHERE rc.checkpoint_id = $4
     ON CONFLICT (organization_id, occurrence_key) DO NOTHING RETURNING id`, [organizationId, eventId, staffId, String(checkpoint.id), timestamp.toISOString(), checkpoint.name]);
  const routeRows = routeEvents.rows[0]?.id ? await client.query(`
    SELECT rc.route_id, rc.checkpoint_id, rc.sequence,
           (cv.id IS NOT NULL) AS visited
      FROM route_checkpoints rc
      JOIN routes r ON r.id = rc.route_id AND r.organization_id = $1 AND r.event_id = $2 AND r.status IN ('ACTIVE', 'COMPLETED')
      LEFT JOIN checkpoint_visits cv ON cv.event_id = $2 AND cv.organization_id = $1 AND cv.checkpoint_id = rc.checkpoint_id AND cv.exited_at IS NULL
     WHERE rc.route_id IN (SELECT route_id FROM route_checkpoints WHERE checkpoint_id = $3)
     ORDER BY rc.route_id, rc.sequence`, [organizationId, eventId, String(checkpoint.id)]) : { rows: [] };
  const progressBefore = new Map();
  for (const row of routeRows.rows) {
    const route = progressBefore.get(row.route_id) || { total: 0, contiguous: 0, checkpoints: [] };
    route.total += 1;
    route.checkpoints.push({ sequence: Number(row.sequence), visited: Boolean(row.visited), checkpointId: String(row.checkpoint_id) });
    progressBefore.set(row.route_id, route);
  }
  for (const route of progressBefore.values()) {
    route.checkpoints.sort((a, b) => a.sequence - b.sequence);
    while (route.checkpoints[route.contiguous]?.visited) route.contiguous += 1;
    route.previousPercent = route.total ? Math.round((route.contiguous / route.total) * 100) : 0;
  }
  for (const [routeId, route] of progressBefore.entries()) {
    const reachedCheckpoint = route.checkpoints.find((item) => item.checkpointId === String(checkpoint.id));
    if (reachedCheckpoint) reachedCheckpoint.visited = true;
    let contiguous = 0;
    while (route.checkpoints[contiguous]?.visited) contiguous += 1;
    const currentPercent = route.total ? Math.round((contiguous / route.total) * 100) : 0;
    if (currentPercent <= route.previousPercent) continue;
    await client.query(`
      INSERT INTO operational_events (organization_id, event_id, type, actor_staff_id, source_entity_id, occurrence_key, occurred_at, metadata)
      VALUES ($1, $2, 'ROUTE_PROGRESS_UPDATED', $3, $4, $5, $6, $7::jsonb)
      ON CONFLICT (organization_id, occurrence_key) DO NOTHING`, [organizationId, eventId, staffId, routeId, `route-progress:${routeId}:${visitId}`, timestamp.toISOString(), JSON.stringify({ routeId, previousPercent: route.previousPercent, currentPercent, progressOccurrenceId: visitId })]);
  }
  const executions = await emitAutomationTriggerInTransaction({
    client, organizationId, eventId, triggerType: 'CHECKPOINT_REACHED', checkpointId: String(checkpoint.id),
    triggerReference: checkpointReference({ visitId, staffId, checkpointId: checkpoint.id, checkpointName: checkpoint.name, enteredAt: timestamp.toISOString() }),
  });
  return { changed: true, entered: true, visitId, operationalEventId: operationalEvent.rows[0]?.id || null, staffName: staff.rows[0].full_name, executions };
});

const markGpsLost = async ({ organizationId, eventId, staffId, now = new Date() }) => db.withTenantTransaction(organizationId, async (client) => {
  const state = await client.query(`
    SELECT s.*, e.status AS event_status, e.start_date, e.end_date, st.status AS staff_status
      FROM staff_tracking_state s
      JOIN events_base e ON e.id = s.event_id AND e.organization_id = s.organization_id
      JOIN staff st ON st.id = s.staff_id AND st.event_id = s.event_id AND st.organization_id = s.organization_id
     WHERE s.organization_id = $1 AND s.event_id = $2 AND s.staff_id = $3
     FOR UPDATE`, [organizationId, eventId, staffId]);
  const row = state.rows[0];
  if (!row || !row.tracking_active || row.staff_status !== 'active' || row.event_status !== 'active') return { changed: false };
  if ((row.start_date && now < new Date(row.start_date)) || (row.end_date && now > new Date(row.end_date))) return { changed: false };
  if (!await hasFeature(organizationId, eventId, 'GPS_TRACKING', client)) return { changed: false, skipped: 'FEATURE_NOT_AVAILABLE' };
  const rules = await client.query(`
    SELECT id, trigger_config, created_at
      FROM automation_rules
     WHERE organization_id = $1 AND event_id = $2 AND trigger_type = 'STAFF_GPS_LOST' AND enabled = TRUE AND deleted_at IS NULL`, [organizationId, eventId]);
  const eligibleRules = [];
  for (const rule of rules.rows) {
    const threshold = Number(rule.trigger_config?.minutes_without_signal);
    const ageMs = now.getTime() - new Date(row.last_location_at).getTime();
    if (ageMs >= threshold * 60000 && new Date(rule.created_at).getTime() <= new Date(row.last_location_at).getTime() + threshold * 60000) eligibleRules.push({ ...rule, threshold });
  }
  if (!eligibleRules.length) return { changed: false };
  const occurrenceId = row.loss_occurrence_id || crypto.randomUUID();
  await client.query(`UPDATE staff_tracking_state SET tracking_active = FALSE, lost_at = COALESCE(lost_at, $2), loss_occurrence_id = $3, updated_at = NOW() WHERE event_id = $1 AND staff_id = $4`, [eventId, now.toISOString(), occurrenceId, staffId]);
  const eventInsert = await client.query(`
    INSERT INTO operational_events (organization_id, event_id, type, actor_staff_id, source_entity_id, occurrence_key, occurred_at, metadata)
    VALUES ($1, $2, 'STAFF_GPS_LOST', $3, $4, $5, $6, $7::jsonb)
    ON CONFLICT (organization_id, occurrence_key) DO NOTHING RETURNING id`, [organizationId, eventId, staffId, staffId, `gps:${occurrenceId}`, now.toISOString(), JSON.stringify({ lastLocationAt: row.last_location_at })]);
  const executions = [];
  if (eventInsert.rows[0]) {
    for (const rule of eligibleRules) {
      const result = await emitAutomationTriggerInTransaction({
        client, organizationId, eventId, triggerType: 'STAFF_GPS_LOST',
        triggerReference: gpsReference({ occurrenceId, staffId, lastLocationAt: row.last_location_at, threshold: rule.threshold }),
      });
      executions.push(...result);
    }
  }
  return { changed: true, occurrenceId, operationalEventId: eventInsert.rows[0]?.id || null, executions };
});

const reconcileGpsLost = async () => {
  const candidates = await db.withGlobalTransaction({ actor: { type: 'worker', name: 'automation-gps-reconciliation' }, reason: 'list-gps-loss-candidates' }, async (client) => {
    const result = await client.query(`
      SELECT DISTINCT s.organization_id, s.event_id, s.staff_id
        FROM staff_tracking_state s
        JOIN events_base e ON e.id = s.event_id AND e.organization_id = s.organization_id
        JOIN automation_rules ar ON ar.organization_id = s.organization_id AND ar.event_id = s.event_id
       WHERE s.tracking_active = TRUE AND ar.enabled = TRUE AND ar.deleted_at IS NULL
         AND ar.trigger_type = 'STAFF_GPS_LOST' AND e.status = 'active' AND e.deleted_at IS NULL
         AND (e.start_date IS NULL OR e.start_date <= NOW())
         AND (e.end_date IS NULL OR e.end_date >= NOW())
         AND s.last_location_at <= NOW() - make_interval(mins => (ar.trigger_config->>'minutes_without_signal')::int)`);
    return result.rows;
  });
  const results = [];
  for (const candidate of candidates) results.push(await markGpsLost(candidate));
  return results;
};

module.exports = { recordValidStaffLocation, recordCheckpointTransition, getCheckpointTransitionsForLocation, shouldBeInsideCheckpoint, markGpsLost, reconcileGpsLost };
