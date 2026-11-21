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
const { recordWorkerPollSuccess } = require('../observability/workerHealth');
const { CLASSIFICATIONS, createStoredFile } = require('../services/storedFileService');
const { runWithGlobalContext } = require('../middleware/tenantContext');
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
      const effectiveOrganizationId = organizationId || job.organization_id;

      // Re-check at execution time. Route middleware protects the request,
      // but a queued job must not become an entitlement bypass after a
      // downgrade or when it was inserted by another internal path.
      if (!(await hasFeature(effectiveOrganizationId, null, 'ADVANCED_EXPORTS'))) {
        throw new Error('ADVANCED_EXPORTS entitlement is required');
      }

      // 1. Fetch data
      const report = await getFinanceReport({ organizationId: effectiveOrganizationId });
      
      // 2. Generate file locally (simulate what sendFinanceExport did but into buffer)
      // We will reuse the FinanceExportService logic. Wait, sendFinanceExport writes to a Response.
      // We need to bypass the Response and just get the buffer.
      // Let's require the internal build functions.
      
      // I will just require XLSX and do it.
      // But we can't easily access buildFinanceWorkbook since it's not exported.
      // So I will just update FinanceExportService later to export it, or I can just mock the response object.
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
      
      // We need to pass the buffer as a stream or directly depending on the StorageFactory implementation.
      // Assuming storage.upload supports Buffer directly or via a simple wrapper.
      // Wait, StorageLocalAdapter in this project supports Buffers directly.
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
  const jobs = await claimExportJobs({
    client: db,
    limit: batchSize,
  });

  for (const job of jobs) {
    await processExportJob(job);
  }

  return jobs.length + reconciliationResults.length;
};

const startFinanceWorker = async ({
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
  batchSize = DEFAULT_BATCH_SIZE,
} = {}) => {
  let stopping = false;

  const stop = async () => {
    stopping = true;
  };

  const loop = async () => {
    while (!stopping) {
      try {
        const processedCount = await pollOnce({ batchSize });
        recordWorkerPollSuccess('finance');

        if (processedCount === 0) {
          await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
        }
      } catch (error) {
        logger.error({ err: error }, 'Finance worker poll failed');
        await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
      }
    }
  };

  process.on('SIGINT', async () => {
    logger.warn('Finance worker stopping');
    await stop();
  });

  process.on('SIGTERM', async () => {
    logger.warn('Finance worker stopping');
    await stop();
  });

  logger.info({ pollIntervalMs, batchSize }, 'Finance worker started');
  await loop();

  return { stop };
};

if (require.main === module) {
  startFinanceWorker()
    .catch((error) => {
      logger.error({ err: error }, 'Finance worker crashed');
      process.exitCode = 1;
    })
    .finally(async () => {
      await db.pool.end();
    });
}

module.exports = {
  startFinanceWorker,
};
