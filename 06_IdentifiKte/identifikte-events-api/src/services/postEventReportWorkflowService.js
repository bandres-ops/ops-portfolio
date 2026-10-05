const db = require('../config/database');
const { logger } = require('../config/logger');
const contractService = require('./postEventReportContractService');
const operationalSummaryService = require('./operationalSummaryService');
const snapshotService = require('./postEventReportSnapshotService');
const artifactService = require('./postEventReportArtifactService');
const { hasFeature } = require('./billing/featureEntitlementService');
const { FEATURE_KEY, canonicalFinishTimestamp, getAutoWorkflowEligibility } = require('./postEventReportEligibilityService');

const WORKFLOW_VERSION = 'post-event-report-workflow.v1';
const TERMINAL_STATUSES = new Set(['READY_TO_SEND', 'FAILED', 'CANCELLED']);
const WAIT_INTERVAL_MS = Math.max(30_000, Number(process.env.POST_EVENT_REPORT_WAIT_INTERVAL_MS) || 60_000);
const MAX_WAIT_HOURS = Math.max(1, Number(process.env.POST_EVENT_REPORT_MAX_WAIT_HOURS) || 48);
const MAX_ATTEMPTS = Math.max(1, Number(process.env.POST_EVENT_REPORT_MAX_ATTEMPTS) || 8);
const LEASE_MS = Math.max(60_000, Number(process.env.POST_EVENT_REPORT_WORKFLOW_LEASE_MS) || 15 * 60 * 1000);
const RETRY_BASE_MS = Math.max(1_000, Number(process.env.POST_EVENT_REPORT_RETRY_BASE_MS) || 60_000);
const RETRY_MAX_MS = Math.max(RETRY_BASE_MS, Number(process.env.POST_EVENT_REPORT_RETRY_MAX_MS) || 60 * 60 * 1000);

const backoffMs = (attempt) => Math.min(RETRY_BASE_MS * (2 ** Math.max(0, Number(attempt || 1) - 1)), RETRY_MAX_MS);

const safeErrorCode = (error) => String(error?.code || error?.name || 'POST_EVENT_REPORT_WORKFLOW_FAILED').slice(0, 80);

const serializeWorkflow = (row) => row ? ({
  id: row.id,
  eventId: row.event_id,
  workflowVersion: row.workflow_version,
  status: row.status,
  currentStep: row.current_step,
  eventFinishedAt: row.event_finished_at,
  notBeforeAt: row.not_before_at,
  nextAttemptAt: row.next_attempt_at,
  attemptCount: row.attempt_count,
  waitAttemptCount: row.wait_attempt_count,
  operationalSummarySnapshotId: row.operational_summary_snapshot_id,
  reportSnapshotId: row.report_snapshot_id,
  artifactId: row.artifact_id,
  qualityStatus: row.quality_status,
  startedAt: row.started_at,
  readyAt: row.ready_at,
  failedAt: row.failed_at,
  cancelledAt: row.cancelled_at,
  lastErrorCode: row.last_error_code,
  lastErrorAt: row.last_error_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
}) : null;

const workflowDeadline = (eventFinishedAt) => new Date(new Date(eventFinishedAt).getTime() + MAX_WAIT_HOURS * 60 * 60 * 1000);

const ensureFinishedWorkflows = async ({ limit = 100 } = {}) => db.withGlobalTransaction(
  { actor: { type: 'worker', name: 'post-event-report-worker' }, reason: 'ensure-finished-post-event-report-workflows' },
  async (client) => {
    const result = await client.query(`
      SELECT e.id, e.organization_id, e.end_date AT TIME ZONE 'UTC' AS end_date, e.updated_at, e.created_at
        FROM events_base e
        JOIN system_feature_activation activation
          ON activation.feature_key = $1
       WHERE (e.status IN ('finished', 'completed') OR (e.status = 'active' AND e.end_date <= (NOW() AT TIME ZONE 'UTC')))
         AND e.deleted_at IS NULL
         AND COALESCE(e.end_date AT TIME ZONE 'UTC', e.updated_at AT TIME ZONE 'UTC', e.created_at AT TIME ZONE 'UTC') >= activation.activated_at
         AND NOT EXISTS (
           SELECT 1 FROM post_event_report_workflows w
            WHERE w.organization_id = e.organization_id
              AND w.event_id = e.id
              AND w.workflow_version = $1
         )
       ORDER BY COALESCE(e.end_date, e.updated_at, e.created_at) ASC
       LIMIT $2
       FOR UPDATE OF e SKIP LOCKED
    `, [FEATURE_KEY, limit]);
    const created = [];
    for (const event of result.rows) {
      const eventFinishedAt = canonicalFinishTimestamp(event);
      const notBeforeAt = new Date(new Date(eventFinishedAt).getTime() + operationalSummaryService.SETTLEMENT_DELAY_SECONDS * 1000);
      const inserted = await client.query(`
        INSERT INTO post_event_report_workflows
          (organization_id, event_id, workflow_version, status, trigger_type, trigger_id,
           event_finished_at, not_before_at, next_attempt_at, max_attempts, current_step)
        VALUES ($1, $2, $3, 'PENDING', 'EVENT_FINISHED', $4, $5, $6, $6, $7, 'WAIT_FOR_SETTLEMENT')
        ON CONFLICT (organization_id, event_id, workflow_version) DO NOTHING
        RETURNING *
      `, [event.organization_id, event.id, WORKFLOW_VERSION, `event-finished:${event.id}:${new Date(eventFinishedAt).toISOString()}`, eventFinishedAt, notBeforeAt, MAX_ATTEMPTS]);
      if (inserted.rows[0]) created.push(serializeWorkflow(inserted.rows[0]));
    }
    return created;
  }
);

const claimDueWorkflows = async ({ workerId, limit = 10 } = {}) => db.withGlobalTransaction(
  { actor: { type: 'worker', name: 'post-event-report-worker' }, reason: 'claim-post-event-report-workflows' },
  async (client) => {
    const leaseExpiresAt = new Date(Date.now() + LEASE_MS);
    const result = await client.query(`
      WITH claimable AS (
        SELECT id
          FROM post_event_report_workflows
         WHERE status NOT IN ('READY_TO_SEND', 'FAILED', 'CANCELLED')
           AND next_attempt_at <= NOW()
           AND (lease_expires_at IS NULL OR lease_expires_at < NOW())
         ORDER BY next_attempt_at ASC, created_at ASC
         LIMIT $1
         FOR UPDATE SKIP LOCKED
      )
      UPDATE post_event_report_workflows w
         SET lease_owner = $2, lease_expires_at = $3, started_at = COALESCE(started_at, NOW()), updated_at = NOW()
        FROM claimable
       WHERE w.id = claimable.id
       RETURNING w.*
    `, [limit, workerId, leaseExpiresAt]);
    return result.rows;
  }
);

const updateWorkflow = (client, workflow, fields) => {
  const entries = Object.entries(fields);
  if (!entries.length) return Promise.resolve(workflow);
  const values = entries.map(([, value]) => value);
  const assignments = entries.map(([key], index) => `${key} = $${index + 2}`).join(', ');
  return client.query(`UPDATE post_event_report_workflows SET ${assignments} WHERE id = $1 AND lease_owner = $${entries.length + 2} RETURNING *`, [workflow.id, ...values, workflow.lease_owner]).then((result) => result.rows[0] || workflow);
};

const scheduleWait = async (workflow, status, step, reason) => db.withTenantTransaction(workflow.organization_id, async (client) => updateWorkflow(client, workflow, {
  status,
  current_step: step,
  next_attempt_at: new Date(Date.now() + WAIT_INTERVAL_MS),
  wait_attempt_count: Number(workflow.wait_attempt_count || 0) + 1,
  last_error_code: reason,
  last_error_at: null,
  lease_owner: null,
  lease_expires_at: null,
}));

const scheduleRetry = async (workflow, error) => {
  const attempt = Number(workflow.attempt_count || 0) + 1;
  const exhausted = attempt >= Number(workflow.max_attempts || MAX_ATTEMPTS);
  return db.withTenantTransaction(workflow.organization_id, async (client) => updateWorkflow(client, workflow, exhausted ? {
    status: 'FAILED',
    failed_at: new Date(),
    last_error_code: safeErrorCode(error),
    last_error_at: new Date(),
    attempt_count: attempt,
    lease_owner: null,
    lease_expires_at: null,
  } : {
    status: 'RETRYING',
    next_attempt_at: new Date(Date.now() + backoffMs(attempt)),
    last_error_code: safeErrorCode(error),
    last_error_at: new Date(),
    attempt_count: attempt,
    lease_owner: null,
    lease_expires_at: null,
  }));
};

const processWorkflow = async (workflow, { workerId = 'post-event-report-worker' } = {}) => {
  if (!workflow || TERMINAL_STATUSES.has(workflow.status)) return serializeWorkflow(workflow);
  try {
    const eligibility = await db.withGlobalTransaction(
      { actor: { type: 'worker', name: 'post-event-report-worker' }, reason: 'revalidate-post-event-report-cutover' },
      (client) => getAutoWorkflowEligibility({ client, organizationId: workflow.organization_id, eventId: workflow.event_id }),
    );
    if (!eligibility.eligible) {
      logger.debug({ eventId: workflow.event_id, organizationId: workflow.organization_id, reason: eligibility.reason, finishedAt: eligibility.finishedAt, activationAt: eligibility.activationAt }, 'Post-event report auto workflow skipped by activation cutover');
      return serializeWorkflow(await db.withTenantTransaction(workflow.organization_id, (client) => updateWorkflow(client, workflow, {
        status: 'CANCELLED', cancelled_at: new Date(), last_error_code: eligibility.reason, lease_owner: null, lease_expires_at: null,
      })));
    }
    const allowed = await db.withTenantTransaction(workflow.organization_id, (client) => hasFeature(workflow.organization_id, workflow.event_id, 'ADVANCED_ANALYTICS', client));
    if (!allowed) {
      return serializeWorkflow(await db.withTenantTransaction(workflow.organization_id, (client) => updateWorkflow(client, workflow, {
        status: 'CANCELLED', cancelled_at: new Date(), last_error_code: 'FEATURE_UNAVAILABLE', lease_owner: null, lease_expires_at: null,
      })));
    }

    if (Date.now() < new Date(workflow.not_before_at).getTime()) {
      return serializeWorkflow(await scheduleWait(workflow, 'WAITING_FOR_SETTLEMENT', 'WAIT_FOR_SETTLEMENT', 'SETTLEMENT_PERIOD_ACTIVE'));
    }

    // The post-event report depends on the canonical operational snapshot.
    // Previously this workflow only polled for that snapshot, while its only
    // producer was an administrator POST. Reconcile it here after settlement
    // so missed/manual finalization cannot leave the report waiting forever.
    const operationalStatus = await operationalSummaryService.status({
      organizationId: workflow.organization_id,
      eventId: workflow.event_id,
    });
    if (operationalStatus.snapshot?.status !== 'FINALIZED') {
      const finalizationEligibility = operationalStatus.eligibility;
      const currentSnapshot = operationalStatus.snapshot;
      const finalizationInProgress = operationalStatus.status === 'FINALIZING'
        && currentSnapshot?.generatedAt
        && Date.now() - new Date(currentSnapshot.generatedAt).getTime() < LEASE_MS;
      if (finalizationEligibility?.status === 'READY_TO_FINALIZE' && !finalizationInProgress) {
        await operationalSummaryService.finalize({
          organizationId: workflow.organization_id,
          eventId: workflow.event_id,
          actorId: null,
          reason: 'EVENT_FINISHED',
        });
      }

      const refreshedStatus = await operationalSummaryService.status({
        organizationId: workflow.organization_id,
        eventId: workflow.event_id,
      });
      if (refreshedStatus.snapshot?.status !== 'FINALIZED') {
        const deadline = workflowDeadline(workflow.event_finished_at);
        if (Date.now() >= deadline) {
          const error = new Error('El resumen operacional no alcanzó el estado final antes del límite de espera');
          error.code = 'OPERATIONAL_SUMMARY_FINALIZATION_DEADLINE';
          return serializeWorkflow(await db.withTenantTransaction(workflow.organization_id, (client) => updateWorkflow(client, workflow, {
            status: 'FAILED', failed_at: new Date(), last_error_code: error.code, last_error_at: new Date(), lease_owner: null, lease_expires_at: null,
          })));
        }
        return serializeWorkflow(await scheduleWait(workflow, 'WAITING_FOR_OPERATIONAL_SUMMARY', 'CHECK_READINESS', refreshedStatus.status || 'OPERATIONAL_SUMMARY_NOT_FINALIZED'));
      }
    }

    const deadline = workflowDeadline(workflow.event_finished_at);
    const contract = await contractService.getPostEventReportContract({ organizationId: workflow.organization_id, eventId: workflow.event_id });
    const readiness = contract?.readiness;
    if (readiness?.status !== 'READY') {
      if (Date.now() >= deadline) {
        const error = new Error('El informe no alcanzó readiness antes del límite de espera');
        error.code = 'POST_EVENT_REPORT_WAIT_DEADLINE';
        return serializeWorkflow(await db.withTenantTransaction(workflow.organization_id, (client) => updateWorkflow(client, workflow, {
          status: 'FAILED', failed_at: new Date(), last_error_code: error.code, last_error_at: new Date(), lease_owner: null, lease_expires_at: null,
        })));
      }
      const waitingStatus = readiness?.reason === 'OPERATIONAL_SUMMARY_NOT_FINALIZED' ? 'WAITING_FOR_OPERATIONAL_SUMMARY' : 'WAITING_FOR_DATA';
      return serializeWorkflow(await scheduleWait(workflow, waitingStatus, 'CHECK_READINESS', readiness?.reason || 'DATA_NOT_READY'));
    }

    await db.withTenantTransaction(workflow.organization_id, (client) => updateWorkflow(client, workflow, { status: 'COMPILING', current_step: 'COMPILE_DATA' }));
    // The snapshot service calls the canonical Part 1 data contract service;
    // this worker never performs registration, attendance, or finance SQL.
    const snapshot = await snapshotService.generateSnapshot({ organizationId: workflow.organization_id, eventId: workflow.event_id, actorId: null, force: false });
    if (!snapshot) throw Object.assign(new Error('No se pudo crear el snapshot del informe'), { code: 'POST_EVENT_REPORT_SNAPSHOT_MISSING' });
    const artifact = await artifactService.ensureArtifact({ organizationId: workflow.organization_id, eventId: workflow.event_id, snapshotId: snapshot.id });
    if (!artifact || artifact.status !== artifactService.ARTIFACT_STATUS.READY) {
      throw Object.assign(new Error('El artifact del informe todavía no está listo'), { code: 'REPORT_ARTIFACT_NOT_READY' });
    }
    const ready = await db.withTenantTransaction(workflow.organization_id, (client) => updateWorkflow(client, workflow, {
      status: 'READY_TO_SEND',
      current_step: 'READY_TO_SEND',
      report_snapshot_id: snapshot.id,
      artifact_id: artifact.id,
      operational_summary_snapshot_id: snapshot.operationalSummarySnapshotId || null,
      quality_status: snapshot.qualityStatus || null,
      ready_at: new Date(),
      last_error_code: null,
      last_error_at: null,
      lease_owner: null,
      lease_expires_at: null,
    }));
    return serializeWorkflow(ready);
  } catch (error) {
    logger.error({ err: error, workflowId: workflow.id, eventId: workflow.event_id }, 'Post-event report workflow step failed');
    return serializeWorkflow(await scheduleRetry(workflow, error));
  }
};

const retryFailedWorkflow = async (organizationId, eventId) => db.withTenantTransaction(organizationId, async (client) => {
  const result = await client.query(`
    UPDATE post_event_report_workflows
       SET status = 'PENDING', current_step = 'WAIT_FOR_SETTLEMENT',
           next_attempt_at = NOW(), attempt_count = 0, failed_at = NULL,
           last_error_code = NULL, last_error_at = NULL,
           lease_owner = NULL, lease_expires_at = NULL, updated_at = NOW()
     WHERE organization_id = $1 AND event_id = $2 AND workflow_version = $3
       AND status = 'FAILED'
     RETURNING *
  `, [organizationId, eventId, WORKFLOW_VERSION]);
  if (result.rows[0]) return serializeWorkflow(result.rows[0]);
  const current = await client.query(
    'SELECT * FROM post_event_report_workflows WHERE organization_id = $1 AND event_id = $2 AND workflow_version = $3 LIMIT 1',
    [organizationId, eventId, WORKFLOW_VERSION],
  );
  return serializeWorkflow(current.rows[0]);
});

const reconcile = async ({ workerId = `post-event-report-worker-${process.pid}`, batchSize = 10 } = {}) => {
  const created = await ensureFinishedWorkflows({ limit: Math.max(batchSize, 100) });
  const claimed = await claimDueWorkflows({ workerId, limit: batchSize });
  const processed = await Promise.all(claimed.map((workflow) => processWorkflow(workflow, { workerId })));
  return { created: created.length, claimed: claimed.length, processed };
};

const getWorkflow = (organizationId, eventId) => db.withTenantTransaction(organizationId, async (client) => {
  const result = await client.query(`SELECT * FROM post_event_report_workflows WHERE organization_id = $1 AND event_id = $2 AND workflow_version = $3 LIMIT 1`, [organizationId, eventId, WORKFLOW_VERSION]);
  return serializeWorkflow(result.rows[0]);
});

module.exports = {
  WORKFLOW_VERSION,
  MAX_WAIT_HOURS,
  WAIT_INTERVAL_MS,
  backoffMs,
  serializeWorkflow,
  ensureFinishedWorkflows,
  claimDueWorkflows,
  processWorkflow,
  retryFailedWorkflow,
  reconcile,
  getWorkflow,
};
