const crypto = require('node:crypto');
const db = require('../config/database');
const { SYSTEM_ALERT_TYPES } = require('./systemOperationalAlertRegistry');
const { EventEmitter } = require('node:events');

const EMAIL_BACKLOG_MINUTES = Math.max(Number(process.env.SYSTEM_EMAIL_BACKLOG_MINUTES) || 15, 5);
const EMAIL_BACKLOG_THRESHOLD = Math.max(Number(process.env.SYSTEM_EMAIL_BACKLOG_THRESHOLD) || 10, 1);
const systemAlertEvents = new EventEmitter();

const emitTransition = (transition) => systemAlertEvents.emit('transition', transition);

const reconcileSystemOperationalAlerts = async () => {
  const transitions = await db.withGlobalTransaction({ actor: { type: 'worker', name: 'system-alert-reconciliation' }, reason: 'reconcile-event-scoped-system-alerts' }, async (client) => {
    const backlog = await client.query(`
      SELECT e.organization_id, e.id AS event_id, COUNT(*)::int AS backlog_count
        FROM events_base e
        JOIN email_jobs j ON j.payload->>'eventId' = e.id::text
       WHERE e.deleted_at IS NULL AND e.status = 'active'
         AND (e.start_date IS NULL OR e.start_date <= NOW() + INTERVAL '24 hours')
         AND (e.end_date IS NULL OR e.end_date >= NOW())
         AND j.status IN ('pending', 'processing')
         AND j.created_at <= NOW() - ($1 * INTERVAL '1 minute')
       GROUP BY e.organization_id, e.id
      HAVING COUNT(*) >= $2`, [EMAIL_BACKLOG_MINUTES, EMAIL_BACKLOG_THRESHOLD]);
    const stateResult = await client.query(`SELECT organization_id, event_id, system_type, state, occurrence_id FROM system_operational_states WHERE system_type = $1 FOR UPDATE`, [SYSTEM_ALERT_TYPES.EMAIL_OPERATIONS_DEGRADED.type]);
    const backlogByEvent = new Map(backlog.rows.map((row) => [`${row.organization_id}:${row.event_id}`, row]));
    const states = new Map(stateResult.rows.map((row) => [`${row.organization_id}:${row.event_id}`, row]));
    const changed = [];
    for (const row of backlog.rows) {
      const key = `${row.organization_id}:${row.event_id}`;
      const current = states.get(key);
      if (current?.state === 'DEGRADED') {
        await client.query(`UPDATE system_operational_states SET last_checked_at = NOW() WHERE organization_id = $1 AND event_id = $2 AND system_type = $3`, [row.organization_id, row.event_id, SYSTEM_ALERT_TYPES.EMAIL_OPERATIONS_DEGRADED.type]);
        continue;
      }
      const occurrenceId = crypto.randomUUID();
      await client.query(`
        INSERT INTO system_operational_states (organization_id, event_id, system_type, state, occurrence_id, degraded_since, recovered_at, last_checked_at)
        VALUES ($1, $2, $3, 'DEGRADED', $4, NOW(), NULL, NOW())
        ON CONFLICT (organization_id, event_id, system_type) DO UPDATE SET state = 'DEGRADED', occurrence_id = EXCLUDED.occurrence_id, degraded_since = NOW(), recovered_at = NULL, last_checked_at = NOW()`, [row.organization_id, row.event_id, SYSTEM_ALERT_TYPES.EMAIL_OPERATIONS_DEGRADED.type, occurrenceId]);
      const policy = SYSTEM_ALERT_TYPES.EMAIL_OPERATIONS_DEGRADED;
      const alert = await client.query(`
        INSERT INTO internal_alerts (organization_id, event_id, idempotency_key, source_type, source_id, audience, severity, title, message)
        VALUES ($1, $2, $3, 'system', $4, 'admins', $5, $6, $7)
      ON CONFLICT (organization_id, idempotency_key) DO NOTHING RETURNING id`, [row.organization_id, row.event_id, `system:${row.event_id}:${policy.type}:${occurrenceId}`, `${policy.type}:${occurrenceId}`, policy.severity, policy.title, policy.message]);
      const operational = await client.query(`
        INSERT INTO operational_events (organization_id, event_id, type, source_entity_id, occurrence_key, occurred_at, metadata)
        VALUES ($1, $2, 'SYSTEM_DEGRADED', NULL, $3, NOW(), $4::jsonb)
        ON CONFLICT (organization_id, occurrence_key) DO NOTHING RETURNING id`, [row.organization_id, row.event_id, `system:${row.event_id}:${policy.type}:${occurrenceId}:degraded`, JSON.stringify({ systemType: policy.type })]);
      changed.push({ organizationId: row.organization_id, eventId: row.event_id, state: 'DEGRADED', alertId: alert.rows[0]?.id || null, operationalEventId: operational.rows[0]?.id || null, systemType: policy.type });
    }
    for (const current of stateResult.rows.filter((row) => row.state === 'DEGRADED')) {
      const key = `${current.organization_id}:${current.event_id}`;
      if (backlogByEvent.has(key)) continue;
      const policy = SYSTEM_ALERT_TYPES[current.system_type];
      await client.query(`UPDATE system_operational_states SET state = 'HEALTHY', recovered_at = NOW(), last_checked_at = NOW() WHERE organization_id = $1 AND event_id = $2 AND system_type = $3 AND state = 'DEGRADED'`, [current.organization_id, current.event_id, current.system_type]);
      const alert = await client.query(`UPDATE internal_alerts SET status = 'RESOLVED', resolved_at = COALESCE(resolved_at, NOW()), updated_at = NOW() WHERE organization_id = $1 AND event_id = $2 AND source_type = 'system' AND source_id = $3 AND status IN ('OPEN', 'ACKNOWLEDGED') RETURNING id`, [current.organization_id, current.event_id, `${current.system_type}:${current.occurrence_id}`]);
      const operational = await client.query(`INSERT INTO operational_events (organization_id, event_id, type, occurrence_key, occurred_at, metadata) VALUES ($1, $2, 'SYSTEM_RECOVERED', $3, NOW(), $4::jsonb) ON CONFLICT (organization_id, occurrence_key) DO NOTHING RETURNING id`, [current.organization_id, current.event_id, `system:${current.event_id}:${current.system_type}:${current.occurrence_id}:recovered`, JSON.stringify({ systemType: current.system_type })]);
      changed.push({ organizationId: current.organization_id, eventId: current.event_id, state: 'HEALTHY', alertId: alert.rows[0]?.id || null, operationalEventId: operational.rows[0]?.id || null, systemType: current.system_type, recoveryMessage: policy?.recoveryMessage });
    }
    return changed;
  });
  transitions.forEach(emitTransition);
  return transitions;
};

module.exports = { EMAIL_BACKLOG_MINUTES, EMAIL_BACKLOG_THRESHOLD, systemAlertEvents, reconcileSystemOperationalAlerts };
