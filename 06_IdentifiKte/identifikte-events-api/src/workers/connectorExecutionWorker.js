const db = require('../config/database');
const { logger } = require('../config/logger');
const executionService = require('../services/connectorExecutionService');
const credentialService = require('../services/connectorCredentialService');
const adapterService = require('../services/connectorAdapterService');
const { recordWorkerPollSuccess } = require('../observability/workerHealth');

const DEFAULT_POLL_INTERVAL_MS = 5000;
const DEFAULT_BATCH_SIZE = 10;
const DEFAULT_LEASE_MS = 15 * 60 * 1000;

const processExecution = async (execution, adapter = adapterService.execute) => {
  let attemptStarted = false;
  try {
    await db.withTenantTransaction(execution.organization_id, (client) => executionService.assertExecutionAllowed({ organizationId: execution.organization_id, execution, client }));
    const result = await db.withTenantTransaction(execution.organization_id, async (client) => { await executionService.startAttempt({ execution, client }); attemptStarted = true; return credentialService.withConnectorCredentials({ organizationId: execution.organization_id, installationId: execution.connector_installation_id, client, fn: (credentials) => ({ credentials }) }); });
    const providerResult = await adapter({ connectorKey: execution.connector_key, operation: execution.operation, input: execution.input_payload, credentials: result.credentials, installation: execution, idempotencyKey: execution.id });
    await db.withTenantTransaction(execution.organization_id, async (client) => { await executionService.finishAttempt({ organizationId: execution.organization_id, executionId: execution.id, attemptNumber: execution.attempt_count, outcome: 'SUCCEEDED', metadata: providerResult?.metadata, client }); await executionService.complete({ organizationId: execution.organization_id, executionId: execution.id, result: providerResult, client }); });
    return { status: 'succeeded' };
  } catch (error) {
    if (attemptStarted) await db.withTenantTransaction(execution.organization_id, async (client) => { const classification = executionService.classifyError(error); await executionService.finishAttempt({ organizationId: execution.organization_id, executionId: execution.id, attemptNumber: execution.attempt_count, outcome: classification === 'RETRYABLE' || classification === 'RATE_LIMITED' ? 'RETRYING' : 'FAILED', error, client }); await executionService.fail({ organizationId: execution.organization_id, execution, error, client }); });
    return { status: 'failed', code: executionService.classifyError(error) };
  }
};

const pollOnce = async ({ workerId, batchSize = DEFAULT_BATCH_SIZE, leaseMs = DEFAULT_LEASE_MS, adapter } = {}) => {
  const jobs = await db.withGlobalTransaction({ actor: { type: 'worker', name: 'connector-execution-worker' }, reason: 'claim-connector-executions' }, (client) => executionService.claim({ client, workerId, limit: batchSize, leaseMs }));
  await Promise.allSettled(jobs.map((job) => processExecution(job, adapter)));
  return jobs.length;
};

let activeWorker = null;
const startConnectorExecutionWorker = async ({ pollIntervalMs = DEFAULT_POLL_INTERVAL_MS, batchSize = DEFAULT_BATCH_SIZE, leaseMs = DEFAULT_LEASE_MS, workerId = `connector-execution-worker-${process.pid}`, registerSignalHandlers = true, pollOnceFn = pollOnce, adapter } = {}) => {
  if (activeWorker) return activeWorker;
  let stopping = false; let timer; let resolveWait;
  const wait = () => new Promise((resolve) => { resolveWait = resolve; timer = setTimeout(() => { timer = null; resolveWait = null; resolve(); }, pollIntervalMs); });
  const loop = async () => { while (!stopping) { try { const count = await pollOnceFn({ workerId, batchSize, leaseMs, adapter }); recordWorkerPollSuccess('connector-execution'); if (!count) await wait(); } catch (error) { logger.error({ err: error, workerId }, 'Connector execution worker poll failed'); await wait(); } } };
  const done = loop().finally(() => { activeWorker = null; });
  const stop = async () => { stopping = true; if (timer) clearTimeout(timer); if (resolveWait) resolveWait(); await done; };
  activeWorker = { workerId, stop, done };
  if (registerSignalHandlers) { process.once('SIGINT', () => { void stop(); }); process.once('SIGTERM', () => { void stop(); }); }
  logger.info({ workerId, pollIntervalMs, batchSize }, 'Connector execution worker started');
  return activeWorker;
};

module.exports = { processExecution, pollOnce, startConnectorExecutionWorker };
