const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { validateRuleDefinition } = require('./automationValidation');
const { hasFeature, createFeatureUnavailableError } = require('./billing/featureEntitlementService');
const { normalizeConditionTree, flattenPredicates } = require('./automationConditions');
const { resumeAtForDelay } = require('./automationDelays');
const { assertOrganizationAutomationLimits } = require('./organizationAutomationLimits');

const EXECUTION_STATUSES = Object.freeze({
  PENDING: 'PENDING', RUNNING: 'RUNNING', SUCCEEDED: 'SUCCEEDED', FAILED: 'FAILED',
  RETRYING: 'RETRYING', WAITING: 'WAITING', SKIPPED: 'SKIPPED', CANCELLED: 'CANCELLED',
  PARTIALLY_FAILED: 'PARTIALLY_FAILED',
});
const DEFAULT_MAX_ATTEMPTS = 4;
const RETRY_DELAYS_MS = Object.freeze([60 * 1000, 5 * 60 * 1000, 15 * 60 * 1000]);
const getExecutor = (client) => client || db;
const RULE_SCOPES = Object.freeze({ EVENT: 'EVENT', ORGANIZATION: 'ORGANIZATION' });

const toRule = (row) => ({
  id: row.id,
  organizationId: row.organization_id,
  eventId: row.event_id,
  scope: row.scope || RULE_SCOPES.EVENT,
  name: row.name,
  triggerType: row.trigger_type,
  triggerConfig: row.trigger_config || {},
  conditions: row.conditions || [],
  conditionTree: row.condition_tree || { type: 'group', operator: 'AND', children: row.conditions || [] },
  conditionSchemaVersion: row.condition_schema_version || (row.condition_tree ? 2 : 1),
  executionPlan: row.execution_plan || [{ id: 'action-0', type: 'ACTION', action: { id: 'action-0', type: row.action_type, config: row.action_config || {} } }],
  actionType: row.action_type,
  actionConfig: row.action_config || {},
  actions: Array.isArray(row.action_config?.actions) ? row.action_config.actions : [{ id: 'action-0', type: row.action_type, config: row.action_config || {} }],
  enabled: row.enabled,
  createdBy: row.created_by,
  lastRunAt: row.last_run_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const toExecution = (row) => ({
  id: row.id,
  automationRuleId: row.automation_rule_id,
  eventId: row.event_id,
  sourceEventId: row.event_id,
  ruleName: row.rule_name || row.rule_snapshot?.name || null,
  eventName: row.event_name || row.event_snapshot?.name || null,
  eventStatus: row.event_status || null,
  scope: row.rule_snapshot?.scope || null,
  triggerType: row.trigger_type,
  triggerReference: row.trigger_reference,
  conditionsSnapshot: row.conditions_snapshot || [],
  conditionTreeSnapshot: row.condition_tree_snapshot || null,
  conditionSchemaVersion: row.condition_schema_version || 1,
  executionPlan: row.execution_plan_snapshot || null,
  currentStep: row.current_step || 0,
  resumeAt: row.resume_at || null,
  eventStartSnapshot: row.event_start_snapshot || null,
  correlationId: row.correlation_id || null,
  causationId: row.causation_id || null,
  rootOccurrenceId: row.root_occurrence_id || null,
  automationDepth: row.automation_depth || 0,
  ruleSnapshot: row.rule_snapshot || {},
  triggerSnapshot: row.trigger_snapshot || {},
  status: row.status,
  attempt: row.attempt,
  scheduledFor: row.scheduled_for,
  startedAt: row.started_at,
  lockedBy: row.locked_by || null,
  completedAt: row.completed_at,
  nextRetryAt: row.next_retry_at,
  errorCode: row.error_code,
  errorMessage: row.error_message_safe,
  createdAt: row.created_at,
});

const assertEventBelongsToOrganization = async (client, eventId, organizationId) => {
  const result = await client.query(
    `SELECT id, organization_id FROM events_base WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1`,
    [eventId, organizationId]
  );
  if (!result.rows[0]) throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
  return result.rows[0];
};

const validateCapacityRuleEvent = async (client, eventId, triggerType, triggerConfig) => {
  if (!['CAPACITY_THRESHOLD_REACHED', 'REMAINING_CAPACITY_THRESHOLD'].includes(triggerType)) return;
  if (!eventId) return;
  const result = await client.query(`
    SELECT COALESCE(NULLIF(settings->>'capacity', '')::int, 0) AS capacity
      FROM events_base WHERE id = $1 AND deleted_at IS NULL LIMIT 1`, [eventId]);
  const capacity = Number(result.rows[0]?.capacity || 0);
  if (capacity <= 0) throw new AppError('Este evento no tiene límite de capacidad', 409, 'EVENT_HAS_NO_CAPACITY_LIMIT');
  if (triggerType === 'REMAINING_CAPACITY_THRESHOLD' && Number(triggerConfig.remaining) > capacity) {
    throw new AppError('El umbral de cupos no puede superar la capacidad del evento', 400, 'INVALID_RULE_CONFIG');
  }
};

const validateOperationsRuleEvent = async (client, organizationId, eventId, triggerType, triggerConfig, enabled = false) => {
  const checkpointTrigger = ['CHECKPOINT_REACHED', 'checkpoint.entered', 'vehicle.checkpoint_reached'].includes(triggerType);
  const gpsTrigger = ['STAFF_GPS_LOST', 'staff.gps_lost', 'staff.gps_restored', 'vehicle.offline', 'vehicle.online', 'vehicle.checkpoint_reached', 'vehicle.destination_reached', 'vehicle.route_deviation'].includes(triggerType);
  const incidentTrigger = ['incident.created', 'incident.severity_changed', 'incident.resolved'].includes(triggerType);
  const routeProgressTrigger = triggerType === 'route.progress_reached';
  if (!checkpointTrigger && !gpsTrigger && !incidentTrigger && !routeProgressTrigger) return;
  if (enabled) {
    const features = [];
    if (checkpointTrigger || routeProgressTrigger) features.push('CHECKPOINTS');
    if (gpsTrigger) features.push('GPS_TRACKING');
    if (incidentTrigger || routeProgressTrigger) features.push('LIVE_OPERATIONS');
    if (['vehicle.offline', 'vehicle.online', 'vehicle.checkpoint_reached', 'vehicle.destination_reached', 'vehicle.route_deviation'].includes(triggerType)) features.push('VEHICLE_TRACKING');
    for (const feature of features) if (!await hasFeature(organizationId, eventId, feature, client)) throw createFeatureUnavailableError(feature);
  }
  if (!['CHECKPOINT_REACHED', 'checkpoint.entered'].includes(triggerType)) return;
  if (triggerConfig.scope === 'SPECIFIC_CHECKPOINT') {
    if (!triggerConfig.checkpoint_id) throw new AppError('Falta configurar checkpoint_id', 400, 'INVALID_RULE_CONFIG');
    const result = await client.query(`
      SELECT 1 FROM events_base
       WHERE id = $1 AND organization_id = $2
         AND EXISTS (
           SELECT 1 FROM jsonb_array_elements(COALESCE(settings->'checkpoints', '[]'::jsonb)) checkpoint
            WHERE checkpoint->>'id' = $3
         )`, [eventId, organizationId, triggerConfig.checkpoint_id]);
    if (!result.rows[0]) throw new AppError('El checkpoint no pertenece al evento', 400, 'CHECKPOINT_EVENT_MISMATCH');
  }
};

const validateConditionReferences = async (client, organizationId, eventId, conditionTree) => {
  const conditions = flattenPredicates(conditionTree);
  const checks = { 'vehicle.id': ['vehicles', 'id'], 'route.id': ['routes', 'id'], 'staff.id': ['staff', 'id'], 'incident.id': ['incidents', 'id'] };
  for (const condition of conditions) {
    if (condition.field === 'event.id') {
      const values = ['IN', 'NOT_IN'].includes(condition.operator) ? condition.value : [condition.value];
      if (eventId && values.some((value) => String(value) !== String(eventId))) throw new AppError('La condición debe referir al mismo evento', 400, 'CONDITION_ENTITY_SCOPE');
      if (!eventId) {
        const result = await client.query('SELECT COUNT(*)::int AS count FROM events_base WHERE id = ANY($1::uuid[]) AND organization_id = $2 AND deleted_at IS NULL', [values, organizationId]);
        if (Number(result.rows[0]?.count || 0) !== values.length) throw new AppError('La condición referencia un evento que no pertenece a la organización', 400, 'CONDITION_ENTITY_SCOPE');
      }
      continue;
    }
    if (condition.field === 'checkpoint.id') {
      const values = ['IN', 'NOT_IN'].includes(condition.operator) ? condition.value : [condition.value];
      const result = eventId
        ? await client.query(`SELECT COUNT(*)::int AS count FROM jsonb_array_elements((SELECT COALESCE(settings->'checkpoints', '[]'::jsonb) FROM events_base WHERE id = $1 AND organization_id = $2)) checkpoint WHERE checkpoint->>'id' = ANY($3::text[])`, [eventId, organizationId, values])
        : await client.query(`SELECT COUNT(DISTINCT checkpoint->>'id')::int AS count
            FROM events_base e, jsonb_array_elements(COALESCE(e.settings->'checkpoints', '[]'::jsonb)) checkpoint
           WHERE e.organization_id = $1 AND e.deleted_at IS NULL AND checkpoint->>'id' = ANY($2::text[])`, [organizationId, values]);
      if (Number(result.rows[0]?.count || 0) !== values.length) throw new AppError('La condición referencia un checkpoint que no pertenece al evento', 400, 'CONDITION_ENTITY_SCOPE');
      continue;
    }
    const check = checks[condition.field];
    if (!check) continue;
    const values = ['IN', 'NOT_IN'].includes(condition.operator) ? condition.value : [condition.value];
    const table = check[0];
    const result = await client.query(`SELECT id FROM ${table} WHERE id = ANY($1::uuid[]) AND organization_id = $2 ${eventId ? 'AND event_id = $3' : ''}`, eventId ? [values, organizationId, eventId] : [values, organizationId]);
    if (result.rows.length !== values.length) throw new AppError('La condición referencia una entidad que no pertenece al evento', 400, 'CONDITION_ENTITY_SCOPE');
  }
};

const validateActionReferences = async (client, organizationId, eventId, actions) => {
  for (const action of actions || []) {
    const config = action.config || {};
    if (action.type === 'SEND_WEBHOOK') {
      const endpoint = await client.query('SELECT 1 FROM webhook_endpoints WHERE id = $1 AND organization_id = $2 LIMIT 1', [config.webhookEndpointId, organizationId]);
      if (!endpoint.rows[0]) throw new AppError('El endpoint webhook no pertenece a la organización', 400, 'WEBHOOK_ORGANIZATION_MISMATCH');
    }
    for (const selector of config.recipients || []) {
      if (selector.type === 'SPECIFIC_STAFF') {
        const result = await client.query(`SELECT COUNT(*)::int AS count FROM staff WHERE id = ANY($1::uuid[]) AND organization_id = $2 ${eventId ? 'AND event_id = $3' : ''} AND status = 'active'`, eventId ? [selector.staffIds, organizationId, eventId] : [selector.staffIds, organizationId]);
        if (Number(result.rows[0]?.count || 0) !== selector.staffIds.length) throw new AppError('Uno de los destinatarios staff no pertenece al evento o está inactivo', 400, 'RECIPIENT_EVENT_MISMATCH');
      }
      if (selector.type === 'SPECIFIC_ORGANIZATION_MEMBERS') {
        const result = await client.query("SELECT COUNT(*)::int AS count FROM users WHERE id = ANY($1::uuid[]) AND organization_id = $2 AND status = 'active'", [selector.userIds, organizationId]);
        if (Number(result.rows[0]?.count || 0) !== selector.userIds.length) throw new AppError('Uno de los destinatarios no pertenece a la organización o está inactivo', 400, 'RECIPIENT_ORGANIZATION_MISMATCH');
      }
    }
  }
};

const listRules = async ({ organizationId, eventId = null, scope = RULE_SCOPES.EVENT, client }) => {
  const executor = getExecutor(client);
  if (scope === RULE_SCOPES.EVENT) await assertEventBelongsToOrganization(executor, eventId, organizationId);
  const result = await executor.query(
    `SELECT * FROM automation_rules WHERE organization_id = $1 AND scope = $2 AND ${scope === RULE_SCOPES.EVENT ? 'event_id = $3' : 'event_id IS NULL'} AND deleted_at IS NULL ORDER BY created_at ASC`,
    scope === RULE_SCOPES.EVENT ? [organizationId, scope, eventId] : [organizationId, scope]
  );
  return result.rows.map(toRule);
};

const createRule = async ({ organizationId, eventId = null, scope = null, createdBy, input, client }) => {
  const executor = getExecutor(client);
  const ruleScope = scope || input?.scope || RULE_SCOPES.EVENT;
  if (scope && input?.scope && scope !== input.scope) throw new AppError('El alcance no coincide con la ruta solicitada', 400, 'INVALID_RULE_SCOPE');
  if (!Object.values(RULE_SCOPES).includes(ruleScope)) throw new AppError('El alcance de la automatización no es válido', 400, 'INVALID_RULE_SCOPE');
  if (ruleScope === RULE_SCOPES.EVENT) await assertEventBelongsToOrganization(executor, eventId, organizationId);
  else if (!await hasFeature(organizationId, null, 'ADVANCED_AUTOMATIONS', executor)) throw createFeatureUnavailableError('ADVANCED_AUTOMATIONS');
  const name = String(input?.name || '').trim();
  if (!name || name.length > 160) throw new AppError('El nombre de la automatización no es válido', 400, 'VALIDATION_ERROR');
  const validated = validateRuleDefinition(input || {});
  if (ruleScope === RULE_SCOPES.ORGANIZATION && validated.trigger.supportsOrganizationScope === false) throw new AppError('Este trigger todavía requiere alcance de evento', 400, 'TRIGGER_SCOPE_UNSUPPORTED');
  if (ruleScope === RULE_SCOPES.ORGANIZATION) await assertOrganizationAutomationLimits(executor, organizationId, validated.conditionTree);
  if ((validated.advancedConditions || validated.hasDelays) && !await hasFeature(organizationId, eventId, 'ADVANCED_AUTOMATIONS', executor)) throw createFeatureUnavailableError('ADVANCED_AUTOMATIONS');
  for (const feature of validated.requiredFeatures || []) if (!await hasFeature(organizationId, eventId, feature, executor)) throw createFeatureUnavailableError(feature);
  await validateCapacityRuleEvent(executor, eventId, validated.trigger.code, validated.triggerConfig);
  if (eventId) await validateOperationsRuleEvent(executor, organizationId, eventId, validated.trigger.code, validated.triggerConfig, Boolean(input?.enabled));
  await validateConditionReferences(executor, organizationId, ruleScope === RULE_SCOPES.EVENT ? eventId : null, validated.conditionTree);
  await validateActionReferences(executor, organizationId, ruleScope === RULE_SCOPES.EVENT ? eventId : null, validated.actions);
  const result = await executor.query(
    `INSERT INTO automation_rules
      (organization_id, event_id, scope, name, trigger_type, trigger_config, action_type, action_config, conditions, condition_tree, condition_schema_version, execution_plan, enabled, created_by)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8::jsonb, $9::jsonb, $10::jsonb, 2, $11::jsonb, FALSE, $12)
     RETURNING *`,
    [organizationId, ruleScope === RULE_SCOPES.EVENT ? eventId : null, ruleScope, name, validated.trigger.code, JSON.stringify(validated.triggerConfig), validated.action.code, JSON.stringify(validated.actionConfig), JSON.stringify(validated.conditions), JSON.stringify(validated.conditionTree), JSON.stringify(validated.executionPlan), createdBy]
  );
  return toRule(result.rows[0]);
};

const updateRule = async ({ organizationId, eventId = null, scope = RULE_SCOPES.EVENT, ruleId, input, client }) => {
  const executor = getExecutor(client);
  if (!Object.values(RULE_SCOPES).includes(scope)) throw new AppError('El alcance de la automatización no es válido', 400, 'INVALID_RULE_SCOPE');
  const current = await executor.query(
    `SELECT * FROM automation_rules WHERE id = $1 AND organization_id = $2 AND scope = $3 AND ${scope === RULE_SCOPES.EVENT ? 'event_id = $4' : 'event_id IS NULL'} AND deleted_at IS NULL FOR UPDATE`,
    scope === RULE_SCOPES.EVENT ? [ruleId, organizationId, scope, eventId] : [ruleId, organizationId, scope]
  );
  if (!current.rows[0]) throw new AppError('Automatización no encontrada', 404, 'NOT_FOUND');
  const row = current.rows[0];
  if (input?.scope && input.scope !== row.scope) throw new AppError('El alcance de una automatización no puede cambiarse', 400, 'INVALID_RULE_SCOPE');
  const sourceEventId = row.event_id;
  const merged = {
    name: input?.name === undefined ? row.name : String(input.name).trim(),
    triggerType: input?.triggerType || row.trigger_type,
    triggerConfig: input?.triggerConfig || row.trigger_config,
    actionType: input?.actionType || row.action_type,
    actionConfig: input?.actionConfig || row.action_config,
    actions: input?.actions === undefined ? (Array.isArray(row.action_config?.actions) ? row.action_config.actions : undefined) : input.actions,
    conditions: input?.conditions === undefined && input?.conditionTree === undefined ? (row.conditions || []) : input.conditions,
    conditionTree: input?.conditionTree === undefined ? (row.condition_tree || undefined) : input.conditionTree,
    steps: input?.steps === undefined
      ? (input?.actions === undefined && input?.actionType === undefined && input?.actionConfig === undefined ? (row.execution_plan || undefined) : undefined)
      : input.steps,
  };
  if (!merged.name || merged.name.length > 160) throw new AppError('El nombre de la automatización no es válido', 400, 'VALIDATION_ERROR');
  const enabled = input?.enabled === undefined ? row.enabled : Boolean(input.enabled);
  const validated = validateRuleDefinition(merged);
  if ((validated.advancedConditions || validated.hasDelays) && !await hasFeature(organizationId, sourceEventId, 'ADVANCED_AUTOMATIONS', executor)) throw createFeatureUnavailableError('ADVANCED_AUTOMATIONS');
  if (row.scope === RULE_SCOPES.ORGANIZATION && (validated.trigger.executionMode !== 'EVENT' || validated.trigger.supportsOrganizationScope === false)) throw new AppError('Este trigger todavía requiere alcance de evento', 400, 'TRIGGER_SCOPE_UNSUPPORTED');
  if (row.scope === RULE_SCOPES.ORGANIZATION) await assertOrganizationAutomationLimits(executor, organizationId, validated.conditionTree, { isUpdate: true });
  for (const feature of validated.requiredFeatures || []) if (!await hasFeature(organizationId, sourceEventId, feature, executor)) throw createFeatureUnavailableError(feature);
  await validateCapacityRuleEvent(executor, sourceEventId, validated.trigger.code, validated.triggerConfig);
  if (sourceEventId) await validateOperationsRuleEvent(executor, organizationId, sourceEventId, validated.trigger.code, validated.triggerConfig, enabled);
  await validateConditionReferences(executor, organizationId, row.scope === RULE_SCOPES.EVENT ? sourceEventId : null, validated.conditionTree);
  await validateActionReferences(executor, organizationId, row.scope === RULE_SCOPES.EVENT ? sourceEventId : null, validated.actions);
  const scheduleChanged = merged.triggerType !== row.trigger_type
    || JSON.stringify(merged.triggerConfig || {}) !== JSON.stringify(row.trigger_config || {});
  if (scheduleChanged) {
    await executor.query(
      `UPDATE automation_executions
          SET status = 'SKIPPED', completed_at = NOW(), locked_at = NULL, locked_by = NULL,
              error_code = 'RULE_RESCHEDULED', error_message_safe = 'La regla fue reprogramada', updated_at = NOW()
        WHERE automation_rule_id = $1 AND status IN ('PENDING', 'RETRYING')`,
      [ruleId]
    );
  }
  const result = await executor.query(
    `UPDATE automation_rules
        SET name = $4, trigger_type = $5, trigger_config = $6::jsonb,
            action_type = $7, action_config = $8::jsonb, conditions = $10::jsonb,
            condition_tree = $11::jsonb, condition_schema_version = 2, execution_plan = $12::jsonb, enabled = $9,
            updated_at = NOW()
      WHERE id = $1 AND organization_id = $2 AND scope = $13
        AND ${scope === RULE_SCOPES.EVENT ? 'event_id = $3' : 'event_id IS NULL'} AND deleted_at IS NULL
      RETURNING *`,
    [ruleId, organizationId, eventId, merged.name, validated.trigger.code, JSON.stringify(validated.triggerConfig), validated.action.code, JSON.stringify(validated.actionConfig), enabled, JSON.stringify(validated.conditions), JSON.stringify(validated.conditionTree), JSON.stringify(validated.executionPlan), scope]
  );
  if (!result.rows[0]) throw new AppError('Automatización no encontrada', 404, 'NOT_FOUND');
  if (!enabled) {
    await executor.query(
      `UPDATE automation_executions SET status = 'SKIPPED', completed_at = NOW(), updated_at = NOW()
      WHERE automation_rule_id = $1 AND status IN ('PENDING', 'RETRYING', 'WAITING')`,
      [ruleId]
    );
  }
  return toRule(result.rows[0]);
};

const deleteRule = async ({ organizationId, eventId = null, scope = RULE_SCOPES.EVENT, ruleId, client }) => {
  const executor = getExecutor(client);
  const result = await executor.query(
    `UPDATE automation_rules SET enabled = FALSE, deleted_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND organization_id = $2 AND scope = $3 AND ${scope === RULE_SCOPES.EVENT ? 'event_id = $4' : 'event_id IS NULL'} AND deleted_at IS NULL RETURNING id`,
    scope === RULE_SCOPES.EVENT ? [ruleId, organizationId, scope, eventId] : [ruleId, organizationId, scope]
  );
  if (!result.rows[0]) throw new AppError('Automatización no encontrada', 404, 'NOT_FOUND');
  await executor.query(
    `UPDATE automation_executions SET status = 'SKIPPED', completed_at = NOW(), updated_at = NOW()
     WHERE automation_rule_id = $1 AND status IN ('PENDING', 'RETRYING', 'WAITING')`,
    [ruleId]
  );
};

const listExecutions = async ({ organizationId, eventId = null, eventFilterId = null, scope = RULE_SCOPES.EVENT, ruleId, status, page = 1, limit = 50, client }) => {
  const executor = getExecutor(client);
  if (scope === RULE_SCOPES.EVENT) await assertEventBelongsToOrganization(executor, eventId, organizationId);
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const params = [organizationId];
  const filters = ['x.organization_id = $1', scope === RULE_SCOPES.EVENT ? 'x.event_id = $2' : "x.automation_rule_id IN (SELECT id FROM automation_rules WHERE organization_id = $1 AND scope = 'ORGANIZATION')"];
  if (scope === RULE_SCOPES.EVENT) params.push(eventId);
  if (eventFilterId) { params.push(eventFilterId); filters.push(`x.event_id = $${params.length}`); }
  if (ruleId) { params.push(ruleId); filters.push(`x.automation_rule_id = $${params.length}`); }
  if (status) { params.push(status); filters.push(`x.status = $${params.length}`); }
  params.push(safeLimit + 1, (safePage - 1) * safeLimit);
  const result = await executor.query(
    `SELECT x.*, r.name AS rule_name, ev.name AS event_name, ev.status AS event_status
       FROM automation_executions x
       JOIN automation_rules r ON r.id = x.automation_rule_id AND r.organization_id = x.organization_id
       LEFT JOIN events_base ev ON ev.id = x.event_id AND ev.organization_id = x.organization_id
      WHERE ${filters.join(' AND ')} ORDER BY x.created_at DESC, x.id DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { items: result.rows.slice(0, safeLimit).map(toExecution), page: safePage, limit: safeLimit, hasMore: result.rows.length > safeLimit };
};

const scheduleExecution = async ({ organizationId, eventId, ruleId, triggerType, triggerReference, idempotencyKey, scheduledFor = new Date(), correlationId = null, causationId = null, rootOccurrenceId = null, automationDepth = 0, client }) => {
  const executor = getExecutor(client);
  const result = await executor.query(
    `INSERT INTO automation_executions
      (organization_id, event_id, automation_rule_id, trigger_type, trigger_reference, idempotency_key, action_type, action_config_snapshot, conditions_snapshot, condition_tree_snapshot, condition_schema_version, execution_plan_snapshot, current_step, resume_at, event_start_snapshot, correlation_id, causation_id, root_occurrence_id, automation_depth, rule_snapshot, trigger_snapshot, status, scheduled_for)
       SELECT organization_id, $3, id, trigger_type, $4, $5, action_type, action_config, conditions, condition_tree, condition_schema_version, execution_plan, 0, NULL, e.start_date, $7, $8, $9, $10,
            jsonb_build_object('id', id, 'name', name, 'scope', scope, 'triggerType', trigger_type, 'triggerConfig', trigger_config, 'actionType', action_type, 'actionConfig', action_config, 'conditions', conditions, 'conditionTree', condition_tree, 'executionPlan', execution_plan),
            jsonb_build_object('type', trigger_type, 'reference', $4), 'PENDING', $6
       FROM automation_rules
       JOIN events_base e ON e.id = $3 AND e.organization_id = automation_rules.organization_id
      WHERE automation_rules.id = $1 AND automation_rules.organization_id = $2 AND (automation_rules.event_id = $3 OR automation_rules.scope = 'ORGANIZATION') AND automation_rules.enabled = TRUE AND automation_rules.deleted_at IS NULL
     ON CONFLICT (automation_rule_id, idempotency_key) DO NOTHING
     RETURNING *`,
    [ruleId, organizationId, eventId, triggerReference, idempotencyKey, scheduledFor, correlationId, causationId, rootOccurrenceId, automationDepth]
  );
  if (result.rows[0]) return toExecution(result.rows[0]);
  const existing = await executor.query(
    `SELECT * FROM automation_executions WHERE automation_rule_id = $1 AND idempotency_key = $2 LIMIT 1`,
    [ruleId, idempotencyKey]
  );
  return existing.rows[0] ? toExecution(existing.rows[0]) : null;
};

const claimExecutions = async ({ client, limit = 10, workerId = 'automation-worker', visibilityTimeoutMs = 15 * 60 * 1000 }) => {
  const executor = getExecutor(client);
  const staleBefore = new Date(Date.now() - visibilityTimeoutMs);
  const result = await executor.query(
    `WITH claimable AS (
       SELECT id FROM automation_executions
        WHERE attempt < $1 AND (
          (status IN ('PENDING', 'RETRYING') AND COALESCE(next_retry_at, scheduled_for) <= NOW())
          OR (status = 'WAITING' AND resume_at <= NOW())
          OR (status = 'RUNNING' AND locked_at < $2)
        )
        ORDER BY COALESCE(next_retry_at, resume_at, scheduled_for) ASC, created_at ASC
        LIMIT $3 FOR UPDATE SKIP LOCKED
     )
     UPDATE automation_executions e
        SET status = 'RUNNING', attempt = e.attempt + 1, started_at = NOW(), locked_at = NOW(), locked_by = $4, updated_at = NOW()
       FROM claimable c WHERE e.id = c.id RETURNING e.*`,
    [DEFAULT_MAX_ATTEMPTS, staleBefore, limit, workerId]
  );
  return result.rows;
};

const completeExecution = async (client, executionId) => {
  const executor = getExecutor(client);
  return executor.query(
    `UPDATE automation_executions e SET status = 'SUCCEEDED', completed_at = NOW(), locked_at = NULL, locked_by = NULL, error_code = NULL, error_message_safe = NULL, updated_at = NOW()
      WHERE e.id = $1 AND e.status = 'RUNNING' RETURNING *`, [executionId]
  );
};

const appendExecutionHistory = (history, entry) => [...(Array.isArray(history) ? history : []), { ...entry, at: new Date().toISOString() }].slice(-50);

const advanceExecutionStep = async (client, execution, plan, currentStep, eventStartSnapshot) => {
  const nextIndex = currentStep + 1;
  const nextStep = plan[nextIndex];
  if (!nextStep) return completeExecution(client, execution.id);
  if (nextStep.type === 'DELAY') {
    const resumeAt = resumeAtForDelay({ delay: nextStep.delay, eventStart: eventStartSnapshot });
    if (resumeAt.getTime() <= Date.now()) {
      return client.query(`UPDATE automation_executions SET status = 'RUNNING', current_step = $2, resume_at = NULL, scheduled_for = NOW(), updated_at = NOW() WHERE id = $1 AND status = 'RUNNING' RETURNING *`, [execution.id, nextIndex + 1]);
    }
    return client.query(`UPDATE automation_executions SET status = 'WAITING', current_step = $2, resume_at = $3, scheduled_for = $3, locked_at = NULL, locked_by = NULL, updated_at = NOW() WHERE id = $1 AND status = 'RUNNING' RETURNING *`, [execution.id, nextIndex, resumeAt]);
  }
  return client.query(`UPDATE automation_executions SET status = 'PENDING', current_step = $2, resume_at = NULL, scheduled_for = NOW(), locked_at = NULL, locked_by = NULL, updated_at = NOW() WHERE id = $1 AND status = 'RUNNING' RETURNING *`, [execution.id, nextIndex]);
};

const resumeWaitingExecution = async ({ client, execution }) => {
  const plan = Array.isArray(execution.execution_plan_snapshot) ? execution.execution_plan_snapshot : null;
  if (!plan) return null;
  const step = plan[Number(execution.current_step || 0)];
  if (!step || step.type !== 'DELAY') return null;
  return advanceExecutionStep(client, execution, plan, Number(execution.current_step || 0), execution.event_start_snapshot);
};

const waitExecution = async ({ client, execution, resumeAt }) => client.query(
  `UPDATE automation_executions SET status = 'WAITING', resume_at = $2, scheduled_for = $2, locked_at = NULL, locked_by = NULL, updated_at = NOW() WHERE id = $1 AND status = 'RUNNING' RETURNING *`,
  [execution.id, resumeAt]
);

const failExecution = async (client, execution, error, retryable = true) => {
  const executor = getExecutor(client);
  const canRetry = retryable && execution.attempt < DEFAULT_MAX_ATTEMPTS;
  const delay = RETRY_DELAYS_MS[Math.min(Math.max(execution.attempt - 1, 0), RETRY_DELAYS_MS.length - 1)] || RETRY_DELAYS_MS.at(-1);
  return executor.query(
    `UPDATE automation_executions SET status = CASE WHEN $2 = 'FAILED' AND EXISTS (SELECT 1 FROM automation_action_executions a WHERE a.automation_execution_id = automation_executions.id AND a.status IN ('SUCCEEDED','SKIPPED')) THEN 'PARTIALLY_FAILED' ELSE $2 END, next_retry_at = $3, completed_at = CASE WHEN $2 = 'FAILED' THEN NOW() ELSE NULL END,
        locked_at = NULL, locked_by = NULL, error_code = $4, error_message_safe = $5, updated_at = NOW()
      WHERE id = $1 AND status = 'RUNNING' RETURNING *`,
    [execution.id, canRetry ? EXECUTION_STATUSES.RETRYING : EXECUTION_STATUSES.FAILED, canRetry ? new Date(Date.now() + delay) : null, error?.code || 'AUTOMATION_EXECUTION_FAILED', String(error?.safeMessage || error?.message || 'No se pudo ejecutar la automatización').slice(0, 500)]
  );
};

module.exports = { EXECUTION_STATUSES, DEFAULT_MAX_ATTEMPTS, RETRY_DELAYS_MS, RULE_SCOPES, toRule, toExecution, listRules, createRule, updateRule, deleteRule, listExecutions, scheduleExecution, claimExecutions, completeExecution, failExecution, advanceExecutionStep, resumeWaitingExecution, waitExecution, appendExecutionHistory };
