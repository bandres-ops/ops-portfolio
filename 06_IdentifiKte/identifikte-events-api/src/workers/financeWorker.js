require('dotenv').config();
const db = require('../config/database');
const { logger } = require('../config/logger');
const {
  EXPORT_JOB_TYPES,
  claimExportJobs,
  markExportJobFailed,
  markExportJobCompleted,
} = require('../services/exportJobQueue');
const { getFinanceReport } = require('../services/finance/financeReportService');
const { buildFinanceExportBuffer } = require('../services/FinanceExportService');
const StorageFactory = require('../services/storage/StorageFactory');
const { recordWorkerPollSuccess, recordWorkerFailure } = require('../observability/workerHealth');
const { CLASSIFICATIONS, createStoredFile } = require('../services/storedFileService');
const { runWithGlobalContext, runWithTenantContext } = require('../middleware/tenantContext');
const { hasFeature } = require('../services/billing/featureEntitlementService');
const { runReconciliationBatch } = require('../services/paymentReconciliationService');

const DEFAULT_POLL_INTERVAL_MS = 10000;
const DEFAULT_BATCH_SIZE = 2; // Keep it low as finance exports are memory-heavy

const processExportJob = async (job) => {
  const jobLogger = logger.child({ jobId: job.id, jobType: job.job_type });
  jobLogger.info('Processing export job');

  try {
    if (job.job_type === EXPORT_JOB_TYPES.FINANCE_EXPORT) {
      const { organizationId, format, page, limit, filenameBase } = job.payload;
      if (!job.organization_id || (organizationId && organizationId !== job.organization_id)) {
        throw new Error('Finance export organization does not match its queued job');
      }
      const effectiveOrganizationId = job.organization_id;

      // Re-check at execution time. Route middleware protects the request,
      // but a queued job must not become an entitlement bypass after a
      // downgrade or when it was inserted by another internal path.
      if (!(await hasFeature(effectiveOrganizationId, null, 'ADVANCED_EXPORTS'))) {
        throw new Error('ADVANCED_EXPORTS entitlement is required');
      }

      const report = await getFinanceReport({ organizationId: effectiveOrganizationId });
      const exportFile = await buildFinanceExportBuffer({
        report,
        format,
        eventPage: page,
        eventLimit: limit,
      });
      const fileBuffer = exportFile.buffer;

      if (!fileBuffer) {
        throw new Error('No se pudo generar el archivo de exportación');
      }

      // Ensure buffer for upload
      // 3. Upload to Storage
      const storage = StorageFactory.getInstance();
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const safeBase = String(filenameBase || 'reporte').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
      const filename = `${safeBase}-${stamp}.${format === 'xlsx' ? 'xlsx' : 'csv'}`;
      const storageKey = `exports/${job.id}/${filename}`;
      
      const uploadedKey = await storage.uploadBuffer(fileBuffer, storageKey);
      await runWithGlobalContext({ actor: { type: 'worker', name: 'finance' }, reason: 'persist-finance-export-file' }, () => createStoredFile({
        organizationId: effectiveOrganizationId,
        storageProvider: (process.env.STORAGE_PROVIDER || 'local').toLowerCase(),
        objectKey: uploadedKey,
        classification: CLASSIFICATIONS.ORGANIZATION_PRIVATE,
        mimeType: exportFile.contentType,
        sizeBytes: fileBuffer.length,
        createdBy: job.requested_by,
      }));
      const privateAccessPath = `/api/uploads/access?key=${encodeURIComponent(uploadedKey)}`;

      await markExportJobCompleted(db, job.id, privateAccessPath);
      jobLogger.info({ fileKey: uploadedKey, organizationId: effectiveOrganizationId }, 'Export job completed successfully');
      
      return { status: 'completed', url: privateAccessPath };
    }

    throw new Error(`Unsupported export job type: ${job.job_type}`);
  } catch (error) {
    await markExportJobFailed(db, job.id, error);
    jobLogger.error({ err: error }, 'Export job failed');
    return { status: 'failed' };
  }
};

const pollOnce = async ({ batchSize }) => {
  const reconciliationResults = await runReconciliationBatch();
  const jobs = await runWithGlobalContext(
    { actor: { type: 'worker', name: 'finance' }, reason: 'claim-finance-export-jobs' },
    () => claimExportJobs({ client: db, limit: batchSize })
  );

  for (const job of jobs) {
    await runWithTenantContext({ scope: 'tenant', organizationId: job.organization_id }, () => processExportJob(job));
  }

  return jobs.length + reconciliationResults.length;
};

const startFinanceWorker = async ({
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
  batchSize = DEFAULT_BATCH_SIZE,
  pollOnceFn = pollOnce,
  registerSignalHandlers = true,
} = {}) => {
  let stopping = false;
  let timer;
  let wake;
  let done;
  const wait = () => new Promise((resolve) => {
    wake = resolve;
    timer = setTimeout(resolve, pollIntervalMs);
  }).finally(() => { timer = null; wake = null; });
  const stop = async () => {
    stopping = true;
    clearTimeout(timer);
    wake?.();
    await done;
  };
  const loop = async () => {
    while (!stopping) {
      try {
        const count = await pollOnceFn({ batchSize });
        recordWorkerPollSuccess('finance');
        if (!stopping && count === 0) await wait();
      } catch (error) {
        recordWorkerFailure('finance', error);
        logger.error({ err: error }, 'Finance worker poll failed');
        if (!stopping) await wait();
      }
    }
  };
  const shutdown = () => { void stop(); };
  if (registerSignalHandlers) {
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  }
  done = loop().finally(() => {
    if (registerSignalHandlers) {
      process.removeListener('SIGINT', shutdown);
      process.removeListener('SIGTERM', shutdown);
    }
  });
  return { stop, done };
};

if (require.main === module) {
  startFinanceWorker().then((worker) => worker.done)
    .catch((error) => { logger.error({ err: error }, 'Finance worker crashed'); process.exitCode = 1; })
    .finally(() => db.pool.end());
}
module.exports = { startFinanceWorker };
