const db = require('../config/database');
const { emitAutomationTriggerInTransaction } = require('./automationTriggerService');
const { conditionsMatch } = require('./automationConditions');

const OPERATIONAL_TRIGGER_MAP = Object.freeze({
  CHECKPOINT_REACHED: ['checkpoint.entered'],
  STAFF_GPS_LOST: ['staff.gps_lost'],
  STAFF_GPS_RESTORED: ['staff.gps_restored'],
  INCIDENT_CREATED: ['incident.created'],
  INCIDENT_SEVERITY_CHANGED: ['incident.severity_changed'],
  INCIDENT_RESOLVED: ['incident.resolved'],
  VEHICLE_OFFLINE: ['vehicle.offline'],
  VEHICLE_ONLINE: ['vehicle.online'],
  VEHICLE_CHECKPOINT_REACHED: ['vehicle.checkpoint_reached'],
  VEHICLE_DESTINATION_REACHED: ['vehicle.destination_reached'],
  VEHICLE_ROUTE_DEVIATED: ['vehicle.route_deviation'],
  ROUTE_PROGRESS_UPDATED: ['route.progress_reached'],
});

const parseMetadata = (value) => {
  if (!value) return {};
  if (typeof value === 'object') return value;
  try { return JSON.parse(value); } catch { return {}; }
};

const safeTriggerReference = (event) => {
  const metadata = parseMetadata(event.metadata);
  const reference = {
    kind: 'operational',
    operationalEventId: event.id,
    eventId: event.event_id,
    organizationId: event.organization_id,
    sourceEntityId: event.source_entity_id || null,
    occurredAt: event.occurred_at,
    type: event.type,
    correlationId: metadata.correlationId || event.id,
    causationId: metadata.causationId || event.id,
    rootOccurrenceId: metadata.rootOccurrenceId || event.id,
    automationDepth: Number(metadata.automationDepth || 0),
  };
  if (event.type === 'CHECKPOINT_REACHED') Object.assign(reference, { checkpointId: event.checkpoint_id || metadata.checkpointId, checkpointName: metadata.checkpointName, staffId: event.actor_staff_id, visitId: metadata.visitId || event.source_entity_id });
  if (event.type.startsWith('STAFF_GPS_')) Object.assign(reference, { staffId: event.actor_staff_id, occurrenceId: metadata.occurrenceId || metadata.lossOccurrenceId, lastLocationAt: metadata.lastLocationAt });
  if (event.type.startsWith('INCIDENT_')) Object.assign(reference, { incidentId: event.source_entity_id, incidentType: metadata.incidentType, severity: metadata.severity || metadata.newSeverity, oldSeverity: metadata.oldSeverity, newSeverity: metadata.newSeverity, status: metadata.status });
  if (event.type.startsWith('VEHICLE_')) Object.assign(reference, { vehicleId: event.source_entity_id, routeId: metadata.routeId, checkpointId: metadata.checkpointId, sequence: metadata.sequence, occurrenceId: metadata.occurrenceId || metadata.offlineOccurrenceId || metadata.deviationOccurrenceId });
  if (event.type === 'ROUTE_PROGRESS_UPDATED') Object.assign(reference, { routeId: event.source_entity_id, previousPercent: Number(metadata.previousPercent || 0), currentPercent: Number(metadata.currentPercent || 0), progressOccurrenceId: metadata.progressOccurrenceId });
  Object.assign(reference, { vehicleType: metadata.vehicleType, staffRole: metadata.staffRole, distanceMeters: metadata.distanceMeters });
  return JSON.stringify(reference);
};

const dispatchOne = async (event) => db.withTenantTransaction(event.organization_id, async (client) => {
  const triggerTypes = OPERATIONAL_TRIGGER_MAP[event.type] || [];
  const executions = [];
  const triggerReference = safeTriggerReference(event);
  const parsedReference = parseMetadata(triggerReference);
  for (const triggerType of triggerTypes) {
    const claimed = await client.query(`
      INSERT INTO automation_operational_dispatches (organization_id, event_id, operational_event_id, trigger_type)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (organization_id, operational_event_id, trigger_type) DO NOTHING
      RETURNING operational_event_id`, [event.organization_id, event.event_id, event.id, triggerType]);
    if (!claimed.rows[0]) continue;
    executions.push(...await emitAutomationTriggerInTransaction({
      client,
      organizationId: event.organization_id,
      eventId: event.event_id,
      triggerType,
      triggerReference,
      idempotencyKey: `operational:${event.id}:${triggerType}`,
      routeProgress: event.type === 'ROUTE_PROGRESS_UPDATED' ? { previousPercent: Number(parseMetadata(event.metadata).previousPercent || 0), currentPercent: Number(parseMetadata(event.metadata).currentPercent || 0) } : null,
      correlationId: parsedReference.correlationId,
      causationId: parsedReference.causationId,
      rootOccurrenceId: parsedReference.rootOccurrenceId,
      automationDepth: parsedReference.automationDepth,
    }));
  }
  return executions;
});

const reconcileOperationalAutomationEvents = async () => {
  const events = await db.withGlobalTransaction({ actor: { type: 'worker', name: 'automation-operational-dispatch' }, reason: 'list-operational-automation-events' }, async (client) => {
    const result = await client.query(`
      SELECT id, organization_id, event_id, type, actor_staff_id, checkpoint_id, source_entity_id, occurred_at, metadata
        FROM operational_events
       WHERE type = ANY($1::text[])
         AND NOT EXISTS (
           SELECT 1 FROM automation_operational_dispatches d
            WHERE d.organization_id = operational_events.organization_id
              AND d.operational_event_id = operational_events.id
              AND d.trigger_type = ANY($2::text[])
         )
       ORDER BY occurred_at ASC
       LIMIT 200`, [Object.keys(OPERATIONAL_TRIGGER_MAP), Object.values(OPERATIONAL_TRIGGER_MAP).flat()]);
    return result.rows;
  });
  const executions = [];
  for (const event of events) executions.push(...await dispatchOne(event));
  return executions;
};

module.exports = { OPERATIONAL_TRIGGER_MAP, safeTriggerReference, reconcileOperationalAutomationEvents };
