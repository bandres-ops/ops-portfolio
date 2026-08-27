const db = require('../config/database');
const { logger } = require('../config/logger');
const { claimExecutions, completeExecution, failExecution, advanceExecutionStep, resumeWaitingExecution, waitExecution } = require('../services/automationService');
const { executeAutomationAction } = require('../services/automationActionExecutor');
const { resumeAtForDelay } = require('../services/automationDelays');
const { hasFeature } = require('../services/billing/featureEntitlementService');
const { scheduleCommunicationAutomations } = require('../services/automationCommunicationScheduler');

const DEFAULT_POLL_INTERVAL_MS = 5000;
const DEFAULT_BATCH_SIZE = 10;
const DEFAULT_VISIBILITY_TIMEOUT_MS = 15 * 60 * 1000;

const processExecution = async (execution, actionExecutor = executeAutomationAction) => {
  try {
    const state = await db.withTenantTransaction(execution.organization_id, async (client) => {
      const state = await client.query(
        `SELECT r.enabled, r.deleted_at, r.scope, r.execution_plan, e.status AS event_status FROM automation_rules r JOIN events_base e ON e.id = $3 AND e.organization_id = r.organization_id
          WHERE r.id = $1 AND r.organization_id = $2 AND (r.event_id = $3 OR r.scope = 'ORGANIZATION') FOR UPDATE`,
        [execution.automation_rule_id, execution.organization_id, execution.event_id]
      );
      const current = state.rows[0];
      if (!current || current.deleted_at || !current.enabled || ['cancelled', 'archived'].includes(current.event_status)) {
        return { skipped: true };
      }
      if (current.scope === 'ORGANIZATION' && !(await hasFeature(execution.organization_id, execution.event_id, 'ADVANCED_AUTOMATIONS', client))) return { skipped: true, reason: 'ADVANCED_AUTOMATIONS_UNAVAILABLE' };
      if (Array.isArray(execution.execution_plan_snapshot) && execution.execution_plan_snapshot.some((step) => step.type === 'DELAY')
        && !(await hasFeature(execution.organization_id, execution.event_id, 'ADVANCED_AUTOMATIONS', client))) return { skipped: true, reason: 'ADVANCED_AUTOMATIONS_UNAVAILABLE' };
      return { skipped: false };
    });
    if (state.skipped) {
      await db.withTenantTransaction(execution.organization_id, (client) => client.query(
        `UPDATE automation_executions SET status = 'SKIPPED', completed_at = NOW(), locked_at = NULL, locked_by = NULL, updated_at = NOW() WHERE id = $1 AND status = 'RUNNING'`,
        [execution.id]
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
      const actionResult = await actionExecutor(stepExecution, { actionOnly: step.action, positionOverride: currentStep });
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
    const actionResult = await actionExecutor(execution);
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
