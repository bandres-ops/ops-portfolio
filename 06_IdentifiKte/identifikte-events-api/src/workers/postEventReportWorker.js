const { logger } = require('../config/logger');
const workflowService = require('../services/postEventReportWorkflowService');
const deliveryService = require('../services/postEventReportDeliveryService');
const { recordWorkerPollSuccess } = require('../observability/workerHealth');

const DEFAULT_POLL_INTERVAL_MS = 60 * 1000;
const DEFAULT_BATCH_SIZE = 10;

const pollOnce = async ({ workerId = `post-event-report-worker-${process.pid}`, batchSize = DEFAULT_BATCH_SIZE } = {}) => {
  const workflowResult = await workflowService.reconcile({ workerId, batchSize });
  const deliveries = await deliveryService.ensureReadyDeliveries({ limit: batchSize });
  return { ...workflowResult, deliveries: deliveries.length };
};

let activeWorker = null;

const startPostEventReportWorker = async ({
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
  batchSize = DEFAULT_BATCH_SIZE,
  workerId = `post-event-report-worker-${process.pid}`,
  registerSignalHandlers = true,
  pollOnceFn = pollOnce,
} = {}) => {
  if (activeWorker) return activeWorker;
  let stopping = false;
  let timer = null;
  let resolver = null;
  const wait = () => new Promise((resolve) => {
    resolver = resolve;
    timer = setTimeout(() => { timer = null; resolver = null; resolve(); }, pollIntervalMs);
  });
  const stop = async () => {
    stopping = true;
    if (timer) clearTimeout(timer);
    if (resolver) resolver();
    await done;
  };
  const loop = async () => {
    while (!stopping) {
      try {
        await pollOnceFn({ workerId, batchSize });
        recordWorkerPollSuccess('post-event-report');
      } catch (error) {
        logger.error({ err: error, workerId }, 'Post-event report worker poll failed');
      }
      if (!stopping) await wait();
    }
  };
  const done = loop().finally(() => { activeWorker = null; });
  activeWorker = { workerId, stop, done };
  if (registerSignalHandlers) {
    process.once('SIGINT', () => { void stop(); });
    process.once('SIGTERM', () => { void stop(); });
  }
  logger.info({ workerId, pollIntervalMs, batchSize }, 'Post-event report worker started');
  return activeWorker;
};

module.exports = { pollOnce, startPostEventReportWorker };
