const db = require('../config/database');

const EXPORT_JOB_TYPES = {
  FINANCE_EXPORT: 'finance_export',
};

const EXPORT_JOB_STATUSES = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
};
const DEFAULT_VISIBILITY_TIMEOUT_MS = 15 * 60 * 1000;
const DEFAULT_MAX_ATTEMPTS = 5;

const getQueryExecutor = (client) => {
  if (client && typeof client.query === 'function') {
    return client;
  }
  return db;
};

const stringifyError = (error) => {
  if (!error) return null;
  const message = error instanceof Error ? error.message : String(error);
  return message;
};

const enqueueExportJob = async ({
  client,
  jobType,
  payload,
  organizationId,
  requestedBy,
  maxAttempts = DEFAULT_MAX_ATTEMPTS,
  idempotencyKey = null,
}) => {
  const executor = getQueryExecutor(client);

  if (!jobType) {
    throw new Error('Export job type is required');
  }

  const result = await executor.query(
    `
      INSERT INTO export_jobs (
        job_type,
        status,
        payload,
        organization_id,
        requested_by,
        max_attempts,
        idempotency_key
      )
      VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7)
      ON CONFLICT DO NOTHING
      RETURNING *
    `,
    [jobType, EXPORT_JOB_STATUSES.PENDING, JSON.stringify(payload || {}), organizationId, requestedBy, maxAttempts, idempotencyKey]
  );

  if (result.rows[0] || !idempotencyKey) return result.rows[0];
  const existing = await executor.query(
    'SELECT * FROM export_jobs WHERE organization_id = $1 AND idempotency_key = $2 LIMIT 1',
    [organizationId, idempotencyKey]
  );
  return existing.rows[0];
};

const claimExportJobs = async ({
  client,
  limit = 1,
  workerId = 'finance-worker',
  visibilityTimeoutMs = DEFAULT_VISIBILITY_TIMEOUT_MS,
} = {}) => {
  const executor = getQueryExecutor(client);

  const result = await executor.query(
    `
      WITH claimable AS (
        SELECT id
        FROM export_jobs
        WHERE attempts < max_attempts
          AND ((status = $2 AND available_at <= NOW())
            OR (status = $3 AND locked_at IS NOT NULL AND locked_at < $4))
        ORDER BY created_at ASC
        LIMIT $1
        FOR UPDATE SKIP LOCKED
      )
      UPDATE export_jobs ej
      SET status = $5,
          attempts = ej.attempts + 1,
          available_at = NOW(),
          locked_at = NOW(),
          locked_by = $6,
          updated_at = NOW()
      FROM claimable
      WHERE ej.id = claimable.id
      RETURNING ej.*
    `,
    [
      limit,
      EXPORT_JOB_STATUSES.PENDING,
      EXPORT_JOB_STATUSES.PROCESSING,
      new Date(Date.now() - Number(visibilityTimeoutMs || DEFAULT_VISIBILITY_TIMEOUT_MS)),
      EXPORT_JOB_STATUSES.PROCESSING,
      workerId,
    ]
  );

  return result.rows;
};

const markExportJobCompleted = async (client, jobId, fileUrl) => {
  const executor = getQueryExecutor(client);

  const result = await executor.query(
    `
      UPDATE export_jobs
      SET status = $2,
          file_url = $3,
          completed_at = NOW(),
          locked_at = NULL,
          locked_by = NULL,
          updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `,
    [jobId, EXPORT_JOB_STATUSES.COMPLETED, fileUrl]
  );

  return result.rows[0];
};

const markExportJobFailed = async (client, jobId, error) => {
  const executor = getQueryExecutor(client);

  const result = await executor.query(
    `
      UPDATE export_jobs
      SET status = CASE WHEN attempts >= max_attempts THEN $2 ELSE $3 END,
          error_message = $4,
          available_at = CASE WHEN attempts >= max_attempts THEN NOW() ELSE NOW() + INTERVAL '1 minute' * LEAST(60, POWER(2, GREATEST(attempts - 1, 0))) END,
          locked_at = NULL,
          locked_by = NULL,
          updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `,
    [jobId, EXPORT_JOB_STATUSES.FAILED, EXPORT_JOB_STATUSES.PENDING, stringifyError(error)]
  );

  return result.rows[0];
};

const getExportJobStatus = async (client, jobId) => {
  const executor = getQueryExecutor(client);
  const result = await executor.query(
    `SELECT * FROM export_jobs WHERE id = $1`,
    [jobId]
  );
  return result.rows[0];
};

const getExportQueueMetrics = async (client = null) => {
  const executor = getQueryExecutor(client);
  const result = await executor.query('SELECT status, COUNT(*)::int AS count FROM export_jobs GROUP BY status');
  return result.rows.reduce((metrics, row) => ({ ...metrics, [row.status]: row.count }), {});
};

module.exports = {
  EXPORT_JOB_TYPES,
  EXPORT_JOB_STATUSES,
  enqueueExportJob,
  claimExportJobs,
  markExportJobCompleted,
  markExportJobFailed,
  getExportJobStatus,
  DEFAULT_VISIBILITY_TIMEOUT_MS,
  getExportQueueMetrics,
};
