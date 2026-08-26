const { EventEmitter } = require('node:events');
const db = require('../config/database');

const PRESENCE_OFFLINE_AFTER_SECONDS = Math.max(Number(process.env.STAFF_PRESENCE_OFFLINE_AFTER_SECONDS) || 180, 90);
const presenceEvents = new EventEmitter();

const isOperationalEvent = (event, now) => event?.status === 'active'
  && (!event.start_date || now >= new Date(event.start_date))
  && (!event.end_date || now <= new Date(event.end_date));

const recordPresenceSignalInTransaction = async ({ client, organizationId, eventId, staffId, now = new Date(), source = 'heartbeat' }) => {
  const eventResult = await client.query(`SELECT id, status, start_date, end_date FROM events_base WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL FOR SHARE`, [eventId, organizationId]);
  const event = eventResult.rows[0];
  if (!isOperationalEvent(event, now)) return { accepted: false, reason: 'EVENT_NOT_ACTIVE' };
  const staffResult = await client.query(`SELECT id FROM staff WHERE id = $1 AND event_id = $2 AND organization_id = $3 AND status = 'active' LIMIT 1`, [staffId, eventId, organizationId]);
  if (!staffResult.rows[0]) return { accepted: false, reason: 'STAFF_NOT_ASSIGNED' };
  const currentResult = await client.query(`SELECT state, online_since FROM staff_presence_state WHERE organization_id = $1 AND event_id = $2 AND staff_id = $3 FOR UPDATE`, [organizationId, eventId, staffId]);
  const current = currentResult.rows[0] || { state: 'NEVER_SEEN', online_since: null };
  const transitioned = current.state !== 'ONLINE';
  const onlineSince = transitioned ? now.toISOString() : (current.online_since || now.toISOString());
  await client.query(`
    INSERT INTO staff_presence_state (organization_id, event_id, staff_id, state, last_signal_at, online_since, offline_since, updated_at)
    VALUES ($1, $2, $3, 'ONLINE', $4, $4, NULL, NOW())
    ON CONFLICT (event_id, staff_id) DO UPDATE SET state = 'ONLINE', last_signal_at = EXCLUDED.last_signal_at,
      online_since = EXCLUDED.online_since, offline_since = NULL, updated_at = NOW()`,
  [organizationId, eventId, staffId, transitioned ? onlineSince : now.toISOString()]);
  let operationalEventId = null;
  if (transitioned) {
    const eventInsert = await client.query(`
      INSERT INTO operational_events (organization_id, event_id, type, actor_staff_id, source_entity_id, occurrence_key, occurred_at, metadata)
      VALUES ($1, $2, 'STAFF_ONLINE', $3, $3, $4, $5, $6::jsonb)
      ON CONFLICT (organization_id, occurrence_key) DO NOTHING RETURNING id`,
    [organizationId, eventId, staffId, `presence:${eventId}:${staffId}:online:${onlineSince}`, now.toISOString(), JSON.stringify({ source })]);
    operationalEventId = eventInsert.rows[0]?.id || null;
  }
  return { accepted: true, changed: transitioned, state: 'ONLINE', operationalEventId };
};

const recordPresenceSignal = async (args) => db.withTenantTransaction(args.organizationId, (client) => recordPresenceSignalInTransaction({ ...args, client }));

const markStaffOffline = async ({ organizationId, eventId, staffId, now = new Date() }) => db.withTenantTransaction(organizationId, async (client) => {
  const result = await client.query(`
    SELECT p.state, p.last_signal_at, p.online_since, e.status AS event_status, e.start_date, e.end_date, s.status AS staff_status
      FROM staff_presence_state p
      JOIN events_base e ON e.id = p.event_id AND e.organization_id = p.organization_id
      JOIN staff s ON s.id = p.staff_id AND s.event_id = p.event_id AND s.organization_id = p.organization_id
     WHERE p.organization_id = $1 AND p.event_id = $2 AND p.staff_id = $3
     FOR UPDATE`, [organizationId, eventId, staffId]);
  const row = result.rows[0];
  if (!row || row.state !== 'ONLINE' || row.staff_status !== 'active' || !isOperationalEvent({ status: row.event_status, start_date: row.start_date, end_date: row.end_date }, now)) return { changed: false };
  if (!row.last_signal_at || now.getTime() - new Date(row.last_signal_at).getTime() < PRESENCE_OFFLINE_AFTER_SECONDS * 1000) return { changed: false };
  await client.query(`UPDATE staff_presence_state SET state = 'OFFLINE', offline_since = $4, updated_at = NOW() WHERE organization_id = $1 AND event_id = $2 AND staff_id = $3 AND state = 'ONLINE'`, [organizationId, eventId, staffId, now.toISOString()]);
  const occurrenceKey = `presence:${eventId}:${staffId}:offline:${row.online_since || row.last_signal_at}`;
  const eventInsert = await client.query(`
    INSERT INTO operational_events (organization_id, event_id, type, actor_staff_id, source_entity_id, occurrence_key, occurred_at, metadata)
    VALUES ($1, $2, 'STAFF_OFFLINE', $3, $3, $4, $5, '{}'::jsonb)
    ON CONFLICT (organization_id, occurrence_key) DO NOTHING RETURNING id`, [organizationId, eventId, staffId, occurrenceKey, now.toISOString()]);
  return { changed: true, state: 'OFFLINE', operationalEventId: eventInsert.rows[0]?.id || null };
});

const reconcileStaffPresence = async () => {
  const candidates = await db.withGlobalTransaction({ actor: { type: 'worker', name: 'staff-presence-reconciliation' }, reason: 'list-stale-staff-presence' }, async (client) => {
    const result = await client.query(`
      SELECT p.organization_id, p.event_id, p.staff_id
        FROM staff_presence_state p
        JOIN events_base e ON e.id = p.event_id AND e.organization_id = p.organization_id
        JOIN staff s ON s.id = p.staff_id AND s.event_id = p.event_id AND s.organization_id = p.organization_id
       WHERE p.state = 'ONLINE' AND p.last_signal_at <= NOW() - ($1 * INTERVAL '1 second')
         AND e.status = 'active' AND e.deleted_at IS NULL
         AND (e.start_date IS NULL OR e.start_date <= NOW()) AND (e.end_date IS NULL OR e.end_date >= NOW())
         AND s.status = 'active'`, [PRESENCE_OFFLINE_AFTER_SECONDS]);
    return result.rows;
  });
  const results = [];
  for (const candidate of candidates) {
    const result = await markStaffOffline(candidate);
    results.push(result);
    if (result.changed) presenceEvents.emit('transition', { eventId: candidate.event_id, staffId: candidate.staff_id, state: 'OFFLINE', operationalEventId: result.operationalEventId });
  }
  return results;
};

module.exports = { PRESENCE_OFFLINE_AFTER_SECONDS, presenceEvents, isOperationalEvent, recordPresenceSignalInTransaction, recordPresenceSignal, markStaffOffline, reconcileStaffPresence };
