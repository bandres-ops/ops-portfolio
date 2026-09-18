const db = require('../config/database');

const EMAIL_JOB_TYPES = {
  REGISTRATION_QR: 'registration_qr',
  PASSWORD_RESET: 'password_reset',
  ADMIN_WELCOME: 'admin_welcome',
  PENDING_PAYMENT: 'pending_payment',
  PASSWORD_CHANGED: 'password_changed',
  EVENT_REMINDER: 'event_reminder',
  AUTOMATION_COMMUNICATION: 'automation_communication',
  TICKET_TRANSFER: 'ticket_transfer',
  MAGIC_LINK: 'magic_link',
  POST_EVENT_REPORT: 'post_event_report',
  EMAIL_VERIFICATION: 'email_verification',
  EMAIL_CHANGE_NOTIFICATION: 'email_change_notification',
};


const EMAIL_JOB_STATUSES = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  SENT: 'sent',
  FAILED: 'failed',
};

const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_BACKOFF_BASE_MS = 60 * 1000;
const DEFAULT_BACKOFF_MAX_MS = 60 * 60 * 1000;
const DEFAULT_VISIBILITY_TIMEOUT_MS = 5 * 60 * 1000;

const getQueryExecutor = (client) => {
  if (client && typeof client.query === 'function') {
    return client;
  }

  return db;
};

const stringifyError = (error) => {
  if (!error) {
    return null;
  }

  const message = error instanceof Error ? error.message : String(error);
  const code = error?.code || error?.name || null;

  return code ? `${code}: ${message}` : message;
};

const computeBackoffDelayMs = (
  attempt,
  baseMs = DEFAULT_BACKOFF_BASE_MS,
  maxMs = DEFAULT_BACKOFF_MAX_MS
) => {
  const safeAttempt = Math.max(1, Number(attempt) || 1);
  const rawDelay = baseMs * (2 ** (safeAttempt - 1));
  return Math.min(rawDelay, maxMs);
};

const enqueueEmailJob = async ({
  client,
  jobType,
  recipientEmail,
  payload,
  correlationId,
  availableAt = new Date(),
  maxAttempts = DEFAULT_MAX_ATTEMPTS,
  organizationId = '00000000-0000-0000-0000-000000000001',
  idempotencyKey = null,
  resetOnConflict = false,
}) => {
  const executor = getQueryExecutor(client);
  const email = String(recipientEmail || '').trim().toLowerCase();

  if (!email) {
    throw new Error('Email recipient is required to enqueue a job');
  }

  if (!jobType) {
    throw new Error('Email job type is required');
  }

  const finalPayload = { ...(payload ?? {}) };
  if (correlationId) {
    finalPayload._correlationId = correlationId;
  }

  const result = await executor.query(
    `
      INSERT INTO email_jobs (
        job_type,
        recipient_email,
        payload,
        status,
        attempts,
        max_attempts,
        available_at,
        organization_id,
        idempotency_key
      )
      VALUES ($1, $2, $3::jsonb, $4, 0, $5, $6, $7, $8)
      ON CONFLICT (organization_id, idempotency_key) WHERE idempotency_key IS NOT NULL
      DO UPDATE SET
        recipient_email = CASE WHEN $9 THEN EXCLUDED.recipient_email ELSE email_jobs.recipient_email END,
        payload = CASE WHEN $9 THEN EXCLUDED.payload ELSE email_jobs.payload END,
        status = CASE WHEN $9 THEN $4 ELSE email_jobs.status END,
        attempts = CASE WHEN $9 THEN 0 ELSE email_jobs.attempts END,
        max_attempts = CASE WHEN $9 THEN EXCLUDED.max_attempts ELSE email_jobs.max_attempts END,
        available_at = CASE WHEN $9 THEN NOW() ELSE email_jobs.available_at END,
        sent_at = CASE WHEN $9 THEN NULL ELSE email_jobs.sent_at END,
        failed_at = CASE WHEN $9 THEN NULL ELSE email_jobs.failed_at END,
        last_error = CASE WHEN $9 THEN NULL ELSE email_jobs.last_error END,
        last_error_code = CASE WHEN $9 THEN NULL ELSE email_jobs.last_error_code END,
        locked_at = CASE WHEN $9 THEN NULL ELSE email_jobs.locked_at END,
        locked_by = CASE WHEN $9 THEN NULL ELSE email_jobs.locked_by END,
        updated_at = NOW()
      RETURNING *
    `,
    [jobType, email, JSON.stringify(finalPayload), EMAIL_JOB_STATUSES.PENDING, maxAttempts, availableAt, organizationId, idempotencyKey, resetOnConflict]
  );

  return result.rows[0];
};

const claimEmailJobs = async ({
  client,
  limit = 10,
  workerId = 'email-worker',
  visibilityTimeoutMs = DEFAULT_VISIBILITY_TIMEOUT_MS,
} = {}) => {
  const executor = getQueryExecutor(client);
  const staleBefore = new Date(Date.now() - Number(visibilityTimeoutMs || DEFAULT_VISIBILITY_TIMEOUT_MS));

  const result = await executor.query(
    `
      WITH claimable AS (
        SELECT id
        FROM email_jobs
        WHERE attempts < max_attempts
          AND (
            (status IN ($2, $3) AND available_at <= NOW())
            OR (status = $4 AND locked_at IS NOT NULL AND locked_at < $5)
          )
        ORDER BY available_at ASC, created_at ASC
        LIMIT $1
        FOR UPDATE SKIP LOCKED
      )
      UPDATE email_jobs ej
      SET status = $6,
          attempts = ej.attempts + 1,
          locked_at = NOW(),
          locked_by = $7,
          updated_at = NOW()
      FROM claimable
      WHERE ej.id = claimable.id
      RETURNING ej.*
    `,
    [
      limit,
      EMAIL_JOB_STATUSES.PENDING,
      EMAIL_JOB_STATUSES.FAILED,
      EMAIL_JOB_STATUSES.PROCESSING,
      staleBefore,
      EMAIL_JOB_STATUSES.PROCESSING,
      workerId,
    ]
  );

  return result.rows;
};

const markEmailJobSent = async (client, jobId) => {
  const executor = getQueryExecutor(client);

  const result = await executor.query(
    `
      UPDATE email_jobs
      SET status = $2,
          sent_at = NOW(),
          failed_at = NULL,
          last_error = NULL,
          last_error_code = NULL,
          locked_at = NULL,
          locked_by = NULL,
          updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `,
    [jobId, EMAIL_JOB_STATUSES.SENT]
  );

  return result.rows[0];
};

const markEmailJobFailed = async (
  client,
  job,
  error,
  { backoffBaseMs = DEFAULT_BACKOFF_BASE_MS, backoffMaxMs = DEFAULT_BACKOFF_MAX_MS } = {}
) => {
  const executor = getQueryExecutor(client);
  const attempt = Number(job?.attempts || 1);
  const maxAttempts = Number(job?.max_attempts || DEFAULT_MAX_ATTEMPTS);
  const terminalFailure = attempt >= maxAttempts;
  const nextAvailableAt = terminalFailure
    ? new Date()
    : new Date(Date.now() + computeBackoffDelayMs(attempt, backoffBaseMs, backoffMaxMs));

  const result = await executor.query(
    `
      UPDATE email_jobs
      SET status = $2,
          available_at = $3,
          failed_at = NOW(),
          last_error = $4,
          last_error_code = $5,
          locked_at = NULL,
          locked_by = NULL,
          updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `,
    [
      job.id,
      EMAIL_JOB_STATUSES.FAILED,
      nextAvailableAt,
      stringifyError(error),
      error?.code || error?.name || null,
    ]
  );

  return result.rows[0];
};

const getEmailQueueMetrics = async (client = null) => {
  const executor = getQueryExecutor(client);
  const result = await executor.query('SELECT status, COUNT(*)::int AS count FROM email_jobs GROUP BY status');
  return result.rows.reduce((metrics, row) => ({ ...metrics, [row.status]: row.count }), {});
};

module.exports = {
  EMAIL_JOB_TYPES,
  EMAIL_JOB_STATUSES,
  DEFAULT_MAX_ATTEMPTS,
  DEFAULT_BACKOFF_BASE_MS,
  DEFAULT_BACKOFF_MAX_MS,
  DEFAULT_VISIBILITY_TIMEOUT_MS,
  computeBackoffDelayMs,
  enqueueEmailJob,
  claimEmailJobs,
  markEmailJobSent,
  markEmailJobFailed,
  stringifyError,
  getEmailQueueMetrics,
};
