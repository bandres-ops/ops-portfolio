const db = require('../config/database');
const { scheduleExecution } = require('./automationService');
const { logger } = require('../config/logger');
const { hasFeature } = require('./billing/featureEntitlementService');
const { conditionsMatch, normalizeConditionTree, hasAdvancedTree } = require('./automationConditions');
const { randomUUID } = require('crypto');

const MAX_AUTOMATION_DEPTH = 5;

const emitAutomationTriggerInTransaction = async ({ client, organizationId, eventId, triggerType, triggerReference, scheduledFor = new Date(), checkpointId = null, idempotencyKey = null, routeProgress = null, correlationId = null, causationId = null, rootOccurrenceId = null, automationDepth = 0 }) => {
    const resolvedCorrelationId = correlationId || randomUUID();
    const resolvedRootOccurrenceId = rootOccurrenceId || resolvedCorrelationId;
    if (Number(automationDepth) >= MAX_AUTOMATION_DEPTH) {
      logger.warn({ organizationId, eventId, triggerType, automationDepth }, 'Automation trigger ignored at maximum depth');
      return [];
    }
    if (!await hasFeature(organizationId, eventId, 'AUTOMATIONS', client)) return [];
    if (triggerType === 'CHECKPOINT_REACHED' && !await hasFeature(organizationId, eventId, 'CHECKPOINTS', client)) return [];
    if (triggerType === 'STAFF_GPS_LOST' && !await hasFeature(organizationId, eventId, 'GPS_TRACKING', client)) return [];
    const filters = [`organization_id = $1`, `trigger_type = $3`, 'enabled = TRUE', 'deleted_at IS NULL', `(scope = 'ORGANIZATION' OR (scope = 'EVENT' AND event_id = $2))`];
    const params = [organizationId, eventId, triggerType];
    if (triggerType === 'CHECKPOINT_REACHED' && checkpointId) {
      params.push(checkpointId);
      filters.push(`(trigger_config->>'scope' = 'ALL_CHECKPOINTS' OR (trigger_config->>'scope' = 'SPECIFIC_CHECKPOINT' AND trigger_config->>'checkpoint_id' = $${params.length}))`);
    }
    let paymentTransition = null;
    let paymentOccurredAt = null;
    if (triggerType === 'REFUND_OR_CHARGEBACK') {
      try {
        const paymentReference = JSON.parse(triggerReference || '{}');
        paymentTransition = paymentReference.transitionType;
        paymentOccurredAt = paymentReference.occurredAt || null;
      } catch { paymentTransition = null; }
      if (paymentOccurredAt) {
        params.push(paymentOccurredAt);
        filters.push(`created_at <= $${params.length}`);
      }
    }
    const rules = await client.query(`SELECT id, scope, trigger_config, conditions, condition_tree, condition_schema_version FROM automation_rules WHERE ${filters.join(' AND ')}`, params);
    const executions = [];
    for (const rule of rules.rows) {
      if (rule.scope === 'ORGANIZATION' && !await hasFeature(organizationId, eventId, 'ADVANCED_AUTOMATIONS', client)) continue;
      if (triggerType === 'REFUND_OR_CHARGEBACK' && !rule.trigger_config?.transitions?.includes(paymentTransition)) continue;
      if (triggerType === 'route.progress_reached') {
        const threshold = Number(rule.trigger_config?.thresholdPercent);
        if (!routeProgress || !Number.isFinite(threshold) || routeProgress.previousPercent >= threshold || routeProgress.currentPercent < threshold) continue;
      }
      let referenceContext = {};
      try { referenceContext = JSON.parse(triggerReference || '{}'); } catch { referenceContext = {}; }
      const rawTree = rule.condition_tree || rule.conditions || [];
      let conditionTree;
      try {
        conditionTree = normalizeConditionTree(rawTree, triggerType).tree;
        if (hasAdvancedTree(conditionTree) && !await hasFeature(organizationId, eventId, 'ADVANCED_AUTOMATIONS', client)) {
          logger.info({ organizationId, eventId, ruleId: rule.id, triggerType }, 'Advanced automation condition skipped without entitlement');
          continue;
        }
        if (!conditionsMatch(conditionTree, { ...referenceContext, eventId, triggerType })) continue;
      } catch (error) {
        logger.warn({ organizationId, eventId, ruleId: rule.id, triggerType, errorCode: error.code }, 'Automation condition configuration is invalid');
        continue;
      }
      const reentry = await client.query(`
        INSERT INTO automation_execution_reentries (organization_id, event_id, automation_rule_id, correlation_id)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (organization_id, automation_rule_id, correlation_id) DO NOTHING
        RETURNING id`, [organizationId, eventId, rule.id, resolvedCorrelationId]);
      if (!reentry.rows[0]) continue;
      const execution = await scheduleExecution({
        organizationId,
        eventId,
        ruleId: rule.id,
        triggerType,
        triggerReference,
        idempotencyKey: idempotencyKey ? `${idempotencyKey}:${rule.id}:${eventId}` : `${rule.id}:${eventId}:${triggerReference}`,
        scheduledFor,
        correlationId: resolvedCorrelationId,
        causationId,
        rootOccurrenceId: resolvedRootOccurrenceId,
        automationDepth: Number(automationDepth) || 0,
        client,
      });
      if (execution) executions.push(execution);
    }
    return executions;
};

// Domain code emits only after durable state is written. The helper can share
// that transaction so a crash cannot leave an operational event without its
// automation execution.
const emitAutomationTrigger = async (input) => db.withTenantTransaction(input.organizationId, (client) => emitAutomationTriggerInTransaction({ ...input, client }));

const capacityReference = ({ triggerType, threshold, previousUsage, currentUsage, previousRemaining, currentRemaining }) => JSON.stringify({
  kind: 'capacity', triggerType, threshold, previousUsage, currentUsage, previousRemaining, currentRemaining,
});

const observeCapacityThresholds = async ({ organizationId, eventId }) => db.withTenantTransaction(organizationId, async (client) => {
  const eventResult = await client.query(`
    SELECT id, organization_id, status,
           COALESCE(NULLIF(settings->>'capacity', '')::int, 0) AS capacity,
           occupied_spots
      FROM events_base
     WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
     FOR UPDATE`, [eventId, organizationId]);
  const event = eventResult.rows[0];
  if (!event) return [];
  if (!await hasFeature(organizationId, eventId, 'AUTOMATIONS', client)) return [];

  const capacity = Number(event.capacity || 0);
  const rawOccupied = Number(event.occupied_spots || 0);
  if (rawOccupied < 0) logger.warn({ event: 'capacity_inconsistency', eventId, organizationId, occupiedSpots: rawOccupied });
  if (capacity <= 0 || event.status !== 'active') return [];

  const occupied = Math.max(rawOccupied, 0);
  const currentUsage = (occupied / capacity) * 100;
  const currentRemaining = capacity - occupied;
  const rules = await client.query(`
    SELECT id, scope, trigger_type, trigger_config, conditions, condition_tree, condition_schema_version
      FROM automation_rules
     WHERE organization_id = $1 AND (event_id = $2 OR scope = 'ORGANIZATION') AND enabled = TRUE AND deleted_at IS NULL
       AND trigger_type IN ('CAPACITY_THRESHOLD_REACHED', 'REMAINING_CAPACITY_THRESHOLD')
     ORDER BY id
     FOR UPDATE`, [organizationId, eventId]);

  const executions = [];
  for (const rule of rules.rows) {
    const stateResult = await client.query(`
      SELECT last_usage, last_remaining
        FROM automation_capacity_rule_state
       WHERE automation_rule_id = $1 AND event_id = $2
       FOR UPDATE`, [rule.id, eventId]);
    const previous = stateResult.rows[0];
    if (!previous) {
      await client.query(`
        INSERT INTO automation_capacity_rule_state
          (automation_rule_id, organization_id, event_id, last_usage, last_remaining)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (automation_rule_id, event_id) DO UPDATE
          SET last_usage = EXCLUDED.last_usage, last_remaining = EXCLUDED.last_remaining, updated_at = NOW()
      `, [rule.id, organizationId, eventId, currentUsage, currentRemaining]);
      continue;
    }

    const previousUsage = Number(previous.last_usage);
    const previousRemaining = Number(previous.last_remaining);
    await client.query(`
      UPDATE automation_capacity_rule_state
         SET last_usage = $2, last_remaining = $3, updated_at = NOW()
       WHERE automation_rule_id = $1 AND event_id = $4`, [rule.id, currentUsage, currentRemaining, eventId]);

    const threshold = rule.trigger_type === 'CAPACITY_THRESHOLD_REACHED'
      ? Number(rule.trigger_config?.percentage)
      : Number(rule.trigger_config?.remaining);
    const crossed = rule.trigger_type === 'CAPACITY_THRESHOLD_REACHED'
      ? previousUsage < threshold && currentUsage >= threshold
      : previousRemaining > threshold && currentRemaining <= threshold;
    if (!crossed) continue;

    const triggerReference = capacityReference({
      triggerType: rule.trigger_type,
      threshold,
      previousUsage,
      currentUsage,
      previousRemaining,
      currentRemaining,
    });
    const conditionTree = rule.condition_tree || rule.conditions || [];
    if (conditionTree && !conditionsMatch(conditionTree, { eventId, triggerType: rule.trigger_type, currentUsage, currentRemaining, percentage: currentUsage, remaining: currentRemaining })) continue;
    if (rule.scope === 'ORGANIZATION' && !await hasFeature(organizationId, eventId, 'ADVANCED_AUTOMATIONS', client)) continue;
    const execution = await scheduleExecution({
      organizationId,
      eventId,
      ruleId: rule.id,
      triggerType: rule.trigger_type,
      triggerReference,
      idempotencyKey: `${rule.id}:event:${eventId}:capacity:${threshold}`,
      client,
    });
    if (execution) executions.push(execution);
  }
  return executions;
});

module.exports = { emitAutomationTrigger, emitAutomationTriggerInTransaction, observeCapacityThresholds };
