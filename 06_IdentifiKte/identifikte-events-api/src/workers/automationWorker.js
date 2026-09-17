const db = require('../config/database');
const { logger } = require('../config/logger');
const { claimExecutions, completeExecution, failExecution, advanceExecutionStep, resumeWaitingExecution, waitExecution } = require('../services/automationService');
const { executeAutomationAction } = require('../services/automationActionExecutor');
const { resumeAtForDelay } = require('../services/automationDelays');
const { hasFeature } = require('../services/billing/featureEntitlementService');
const { scheduleCommunicationAutomations } = require('../services/automationCommunicationScheduler');
const { getAction } = require('../services/automationRegistry');
const { hasAdvancedTree } = require('../services/automationConditions');
const { recordWorkerPollSuccess } = require('../observability/workerHealth');

const DEFAULT_POLL_INTERVAL_MS = 5000;
const DEFAULT_BATCH_SIZE = 10;
const DEFAULT_VISIBILITY_TIMEOUT_MS = 15 * 60 * 1000;

const CHECKPOINT_TRIGGERS = new Set(['CHECKPOINT_REACHED', 'checkpoint.entered', 'vehicle.checkpoint_reached', 'vehicle.destination_reached', 'route.progress_reached']);
const GPS_TRIGGERS = new Set(['STAFF_GPS_LOST', 'staff.gps_lost', 'staff.gps_restored', 'vehicle.offline', 'vehicle.online', 'vehicle.checkpoint_reached', 'vehicle.destination_reached', 'vehicle.route_deviation']);
const LIVE_OPERATIONS_TRIGGERS = new Set(['incident.created', 'incident.severity_changed', 'incident.resolved', 'route.progress_reached']);
const VEHICLE_TRIGGERS = new Set(['vehicle.offline', 'vehicle.online', 'vehicle.checkpoint_reached', 'vehicle.destination_reached', 'vehicle.route_deviation']);

const executionFeatures = (execution, rule) => {
  const features = new Set(['AUTOMATIONS']);
  if (rule?.scope === 'ORGANIZATION' || execution.execution_plan_snapshot?.some((step) => step.type === 'DELAY') || hasAdvancedTree(execution.condition_tree_snapshot)) {
    features.add('ADVANCED_AUTOMATIONS');
  }
  if (CHECKPOINT_TRIGGERS.has(execution.trigger_type)) features.add('CHECKPOINTS');
  if (GPS_TRIGGERS.has(execution.trigger_type)) features.add('GPS_TRACKING');
  if (LIVE_OPERATIONS_TRIGGERS.has(execution.trigger_type)) features.add('LIVE_OPERATIONS');
  if (VEHICLE_TRIGGERS.has(execution.trigger_type)) features.add('VEHICLE_TRACKING');
  const actions = Array.isArray(execution.execution_plan_snapshot)
    ? execution.execution_plan_snapshot.filter((step) => step.type === 'ACTION').map((step) => step.action)
    : [{ type: execution.action_type }];
  for (const action of actions) {
    const requiredFeature = getAction(action?.type)?.requiredFeature;
    if (requiredFeature) features.add(requiredFeature);
  }
  return [...features];
};

const loadCurrentRule = async (client, execution) => {
  const result = await client.query(
    `SELECT r.enabled, r.deleted_at, r.scope, e.status AS event_status, o.status AS organization_status
       FROM automation_rules r
       JOIN events_base e ON e.id = $3 AND e.organization_id = r.organization_id
       JOIN organizations o ON o.id = r.organization_id
      WHERE r.id = $1 AND r.organization_id = $2 AND (r.event_id = $3 OR r.scope = 'ORGANIZATION')
      FOR UPDATE`,
    [execution.automation_rule_id, execution.organization_id, execution.event_id]
  );
  return result.rows[0];
};

const isExecutionEntitled = async (client, execution, rule) => {
  if (!rule || rule.deleted_at || !rule.enabled || ['cancelled', 'archived'].includes(rule.event_status)) return { allowed: false, reason: 'RULE_NOT_ELIGIBLE' };
  if (rule.organization_status !== 'active') return { allowed: false, reason: 'ORGANIZATION_NOT_ACTIVE' };
  for (const feature of executionFeatures(execution, rule)) {
    if (!await hasFeature(execution.organization_id, execution.event_id, feature, client)) return { allowed: false, reason: 'ENTITLEMENT_LOST' };
  }
  return { allowed: true };
};

const revalidateExecution = async (execution) => db.withTenantTransaction(execution.organization_id, async (client) => {
  const rule = await loadCurrentRule(client, execution);
  return isExecutionEntitled(client, execution, rule);
});

const processExecution = async (execution, actionExecutor = executeAutomationAction) => {
  try {
    const state = await db.withTenantTransaction(execution.organization_id, async (client) => {
      const current = await loadCurrentRule(client, execution);
      const eligibility = await isExecutionEntitled(client, execution, current);
      return { skipped: !eligibility.allowed, reason: eligibility.reason };
    });
    if (state.skipped) {
      await db.withTenantTransaction(execution.organization_id, (client) => client.query(
          `UPDATE automation_executions SET status = 'SKIPPED', completed_at = NOW(), locked_at = NULL, locked_by = NULL, error_code = $2, error_message_safe = $3, updated_at = NOW() WHERE id = $1 AND status = 'RUNNING'`,
        [execution.id, state.reason || 'RULE_NOT_ELIGIBLE', state.reason === 'ENTITLEMENT_LOST' ? 'La automatización ya no está habilitada para esta organización.' : 'La regla ya no es elegible.']
      ));
      return { status: 'skipped' };
    }
    const plan = Array.isArray(execution.execution_plan_snapshot) ? execution.execution_plan_snapshot : null;
    if (plan) {
      const currentStep = Number(execution.current_step || 0);
      const step = plan[currentStep];
      if (!step) {
        await db.withTenantTransaction(execution.organization_id, (client) => completeExecution(client, execution.id));
        return { status: 'succeeded' };
      }
      if (step.type === 'DELAY') {
        const resumeAt = resumeAtForDelay({ delay: step.delay, eventStart: execution.event_start_snapshot });
        await db.withTenantTransaction(execution.organization_id, (client) => resumeAt.getTime() > Date.now()
          ? waitExecution({ client, execution, resumeAt })
          : resumeWaitingExecution({ client, execution }));
        return { status: 'waiting' };
      }
      const stepExecution = { ...execution, action_config_snapshot: { ...(step.action.config || {}), actions: [step.action] }, action_type: step.action.type };
      // Actions may eventually call Resend or another provider. Keep all
      // network-capable work outside PostgreSQL transactions.
      const actionResult = await actionExecutor(stepExecution, { actionOnly: step.action, positionOverride: currentStep, beforeAction: async () => (await revalidateExecution(execution)).allowed });
      if (actionResult?.status === 'skipped') {
        await db.withTenantTransaction(execution.organization_id, (client) => client.query(
          `UPDATE automation_executions SET status = 'SKIPPED', completed_at = NOW(), locked_at = NULL, locked_by = NULL, error_code = $2, error_message_safe = $3, updated_at = NOW() WHERE id = $1 AND status = 'RUNNING'`,
          [execution.id, actionResult.code || 'AUTOMATION_SKIPPED', actionResult.reason || 'La condición ya no aplica']
        ));
        return { status: 'skipped' };
      }
      await db.withTenantTransaction(execution.organization_id, (client) => advanceExecutionStep(client, execution, plan, currentStep, execution.event_start_snapshot));
      return { status: 'succeeded' };
    }
    // Actions may eventually call Resend or another provider. Keep all
    // network-capable work outside PostgreSQL transactions.
    const actionResult = await actionExecutor(execution, { beforeAction: async () => (await revalidateExecution(execution)).allowed });
    if (actionResult?.status === 'skipped') {
      await db.withTenantTransaction(execution.organization_id, (client) => client.query(
        `UPDATE automation_executions SET status = 'SKIPPED', completed_at = NOW(), locked_at = NULL, locked_by = NULL, error_code = $2, error_message_safe = $3, updated_at = NOW() WHERE id = $1 AND status = 'RUNNING'`,
        [execution.id, actionResult.code || 'AUTOMATION_SKIPPED', actionResult.reason || 'La condición ya no aplica']
      ));
      return { status: 'skipped' };
    }
    await db.withTenantTransaction(execution.organization_id, (client) => completeExecution(client, execution.id));
    return { status: 'succeeded' };
  } catch (error) {
    await db.withTenantTransaction(execution.organization_id, (client) => failExecution(client, execution, error, error.retryable !== false));
    return { status: 'failed', retryable: error.retryable !== false };
  }
};

const pollOnce = async ({ workerId, batchSize, visibilityTimeoutMs, actionExecutor }) => {
  const jobs = await db.withGlobalTransaction(
    { actor: { type: 'worker', name: 'automation-worker' }, reason: 'claim-automation-executions' },
    (client) => claimExecutions({ client, limit: batchSize, workerId, visibilityTimeoutMs })
  );
  await Promise.allSettled(jobs.map((job) => processExecution(job, actionExecutor)));
  return jobs.length;
};

let activeWorker = null;
const startAutomationWorker = async ({ pollIntervalMs = DEFAULT_POLL_INTERVAL_MS, batchSize = DEFAULT_BATCH_SIZE, visibilityTimeoutMs = DEFAULT_VISIBILITY_TIMEOUT_MS, workerId = `automation-worker-${process.pid}`, registerSignalHandlers = true, pollOnceFn = pollOnce, actionExecutor, scheduleFn = scheduleCommunicationAutomations } = {}) => {
  if (activeWorker) return activeWorker;
  let stopping = false;
  let timer = null;
  let resolver = null;
  let lastScheduleRun = 0;
  const scheduleIntervalMs = 60 * 1000;
  const wait = () => new Promise((resolve) => { resolver = resolve; timer = setTimeout(() => { timer = null; resolver = null; resolve(); }, pollIntervalMs); });
  const stop = async () => { stopping = true; if (timer) clearTimeout(timer); if (resolver) resolver(); await done; };
  const loop = async () => {
    while (!stopping) {
      try {
        if (Date.now() - lastScheduleRun >= scheduleIntervalMs) {
          lastScheduleRun = Date.now();
          await scheduleFn().catch((error) => logger.error({ err: error, workerId }, 'Automation communication scheduler failed'));
        }
        const count = await pollOnceFn({ workerId, batchSize, visibilityTimeoutMs, actionExecutor });
        recordWorkerPollSuccess('automation');
        if (count === 0) await wait();
      } catch (error) {
        logger.error({ err: error, workerId }, 'Automation worker poll failed');
        await wait();
      }
    }
  };
  const done = loop().finally(() => { activeWorker = null; });
  const handle = { workerId, stop, done };
  activeWorker = handle;
  if (registerSignalHandlers) {
    process.once('SIGINT', () => { void stop(); });
    process.once('SIGTERM', () => { void stop(); });
  }
  logger.info({ workerId, pollIntervalMs, batchSize }, 'Automation worker started');
  return handle;
};

module.exports = { startAutomationWorker, pollOnce, processExecution };
