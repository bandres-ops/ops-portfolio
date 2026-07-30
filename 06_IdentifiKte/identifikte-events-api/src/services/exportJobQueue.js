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
        requested_by
      )
      VALUES ($1, $2, $3::jsonb, $4, $5)
      RETURNING *
    `,
    [jobType, EXPORT_JOB_STATUSES.PENDING, JSON.stringify(payload || {}), organizationId, requestedBy]
  );

  return result.rows[0];
};

const claimExportJobs = async ({
  client,
  limit = 1,
} = {}) => {
  const executor = getQueryExecutor(client);

  const result = await executor.query(
    `
      WITH claimable AS (
        SELECT id
        FROM export_jobs
        WHERE status = $2
        ORDER BY created_at ASC
        LIMIT $1
        FOR UPDATE SKIP LOCKED
      )
      UPDATE export_jobs ej
      SET status = $3,
          updated_at = NOW()
      FROM claimable
      WHERE ej.id = claimable.id
      RETURNING ej.*
    `,
    [
      limit,
      EXPORT_JOB_STATUSES.PENDING,
      EXPORT_JOB_STATUSES.PROCESSING,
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
      SET status = $2,
          error_message = $3,
          updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `,
    [jobId, EXPORT_JOB_STATUSES.FAILED, stringifyError(error)]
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

module.exports = {
  EXPORT_JOB_TYPES,
  EXPORT_JOB_STATUSES,
  enqueueExportJob,
  claimExportJobs,
  markExportJobCompleted,
  markExportJobFailed,
  getExportJobStatus,
};
