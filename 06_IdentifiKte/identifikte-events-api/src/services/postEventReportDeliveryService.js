const db = require('../config/database');
const { tenantStore } = require('../middleware/tenantContext');
const { enqueueEmailJob, EMAIL_JOB_TYPES } = require('./emailJobQueue');
const { sendMail } = require('./emailTransport');
const { hasFeature } = require('./billing/featureEntitlementService');
const recipientResolver = require('./postEventReportRecipientResolver');
const { buildEmail, TEMPLATE_VERSION } = require('./postEventReportEmailTemplate');
const { AppError } = require('../middleware/errorHandler');
const { getAutoWorkflowEligibility } = require('./postEventReportEligibilityService');
const artifactService = require('./postEventReportArtifactService');

const MAX_ATTEMPTS = Math.max(1, Number(process.env.POST_EVENT_REPORT_DELIVERY_MAX_ATTEMPTS) || 5);
const RETRY_BASE_MS = Math.max(1_000, Number(process.env.POST_EVENT_REPORT_DELIVERY_RETRY_BASE_MS) || 60_000);
const RETRY_MAX_MS = Math.max(RETRY_BASE_MS, Number(process.env.POST_EVENT_REPORT_DELIVERY_RETRY_MAX_MS) || 60 * 60 * 1000);
const RESEND_COOLDOWN_MS = Math.max(60_000, Number(process.env.POST_EVENT_REPORT_MANUAL_RESEND_COOLDOWN_MS) || 5 * 60 * 1000);
const DELIVERY_STATUSES = Object.freeze({ PENDING: 'PENDING', SENDING: 'SENDING', SENT: 'SENT', DELIVERED: 'DELIVERED', RETRYING: 'RETRYING', FAILED: 'FAILED', DEAD: 'DEAD', CANCELLED: 'CANCELLED', BLOCKED_NO_RECIPIENT: 'BLOCKED_NO_RECIPIENT' });

const backoffMs = (attempt) => Math.min(RETRY_BASE_MS * (2 ** Math.max(0, Number(attempt || 1) - 1)), RETRY_MAX_MS);
const safeErrorCode = (error) => String(error?.code || error?.name || 'EMAIL_DELIVERY_FAILED').slice(0, 80);

const serializeRecipient = (row) => ({
  id: row.id,
  recipientType: row.recipient_type,
  email: row.email_snapshot,
  displayName: row.display_name_snapshot,
  status: row.status,
  providerStatus: row.provider_status,
  sentAt: row.sent_at,
});

const serializeAttempt = (row) => ({
  id: row.id,
  recipientId: row.recipient_id,
  attemptNumber: row.attempt_number,
  startedAt: row.started_at,
  completedAt: row.completed_at,
  status: row.status,
  provider: row.provider,
  providerMessageId: row.provider_message_id,
  providerSafeCode: row.provider_safe_code,
  retryAfterAt: row.retry_after_at,
  durationMs: row.duration_ms,
  safeErrorCode: row.safe_error_code,
});

const serializeDelivery = (row, recipients = null, attempts = null) => row ? ({
  id: row.id,
  eventId: row.event_id,
  workflowId: row.workflow_id,
  reportSnapshotId: row.report_snapshot_id,
  artifactId: row.artifact_id,
  deliveryVersion: row.delivery_version,
  status: row.status,
  recipientCount: row.recipient_count,
  subject: row.subject_snapshot,
  templateVersion: row.template_version,
  scheduledAt: row.scheduled_at,
  nextAttemptAt: row.next_attempt_at,
  attemptCount: row.history_attempt_count == null ? (attempts ? attempts.length : Number(row.attempt_count || 0)) : Number(row.history_attempt_count),
  summaryAttemptCount: Number(row.attempt_count || 0),
  attemptHistoryAvailable: row.history_attempt_count == null ? (attempts ? attempts.length > 0 || Number(row.attempt_count || 0) === 0 : true) : Number(row.history_attempt_count) > 0 || Number(row.attempt_count || 0) === 0,
  createdAt: row.created_at,
  startedAt: row.started_at,
  sentAt: row.sent_at,
  deliveredAt: row.delivered_at,
  failedAt: row.failed_at,
  providerMessageId: row.provider_message_id,
  lastErrorCode: row.last_error_code,
  manualResendOfDeliveryId: row.manual_resend_of_delivery_id,
  createdByType: row.created_by_type,
  recipients: recipients?.map(serializeRecipient),
  attempts: attempts?.map(serializeAttempt),
}) : null;

const loadReadyMaterial = async (client, { organizationId, eventId, workflowId, reportSnapshotId }) => {
  const result = await client.query(`
    SELECT w.*, s.report_data, s.branding_snapshot, s.event_name_snapshot, s.organization_name_snapshot,
           s.timezone_snapshot, s.currency_snapshot, s.status AS snapshot_status
      FROM post_event_report_workflows w
      JOIN post_event_report_snapshots s ON s.id = w.report_snapshot_id
     WHERE w.organization_id = $1 AND w.event_id = $2 AND w.id = $3
       AND w.status = 'READY_TO_SEND' AND w.report_snapshot_id = $4
       AND s.organization_id = $1 AND s.event_id = $2 AND s.status = 'FINALIZED'
     LIMIT 1
  `, [organizationId, eventId, workflowId, reportSnapshotId]);
  return result.rows[0] || null;
};

const insertDelivery = async (client, { organizationId, eventId, workflow, snapshot, actorId = null, manualResendOfDeliveryId = null }) => {
  if (!workflow.artifact_id) {
    throw Object.assign(new Error('El artifact del informe es requerido antes de crear la delivery'), { code: 'REPORT_ARTIFACT_REQUIRED' });
  }
  const recipients = await recipientResolver.resolveRecipients(client, { organizationId, eventId });
  const firstExisting = await client.query(`SELECT * FROM post_event_report_deliveries WHERE organization_id = $1 AND workflow_id = $2 AND report_snapshot_id = $3 AND created_by_type = 'SYSTEM' LIMIT 1`, [organizationId, workflow.id, snapshot.id]);
  if (firstExisting.rows[0] && !manualResendOfDeliveryId) {
    await client.query(`UPDATE post_event_report_workflows SET delivery_id = $2 WHERE id = $1 AND delivery_id IS NULL`, [workflow.id, firstExisting.rows[0].id]);
    return { delivery: firstExisting.rows[0], created: false };
  }
  if (!recipients.length) {
    const blocked = await client.query(`INSERT INTO post_event_report_deliveries (organization_id,event_id,workflow_id,report_snapshot_id,artifact_id,delivery_version,status,recipient_count,subject_snapshot,template_version,max_attempts,created_by_type,created_by_id,manual_resend_of_delivery_id) VALUES ($1,$2,$3,$4,$5,$6,'BLOCKED_NO_RECIPIENT',0,$7,$8,$9,$10,$11,$12) RETURNING *`, [organizationId, eventId, workflow.id, snapshot.id, workflow.artifact_id || null, await nextVersion(client, workflow.id, snapshot.id), `Informe post-evento — ${snapshot.event.name}`, TEMPLATE_VERSION, MAX_ATTEMPTS, manualResendOfDeliveryId ? 'ADMIN' : 'SYSTEM', actorId, manualResendOfDeliveryId]);
    await client.query(`UPDATE post_event_report_workflows SET delivery_id = $2 WHERE id = $1 AND delivery_id IS NULL`, [workflow.id, blocked.rows[0].id]);
    return { delivery: blocked.rows[0], created: true };
  }
  const delivery = await client.query(`INSERT INTO post_event_report_deliveries (organization_id,event_id,workflow_id,report_snapshot_id,artifact_id,delivery_version,status,recipient_count,subject_snapshot,template_version,max_attempts,created_by_type,created_by_id,manual_resend_of_delivery_id) VALUES ($1,$2,$3,$4,$5,$6,'PENDING',$7,$8,$9,$10,$11,$12,$13) RETURNING *`, [organizationId, eventId, workflow.id, snapshot.id, workflow.artifact_id || null, await nextVersion(client, workflow.id, snapshot.id), recipients.length, `Informe post-evento — ${snapshot.event.name}`, TEMPLATE_VERSION, MAX_ATTEMPTS, manualResendOfDeliveryId ? 'ADMIN' : 'SYSTEM', actorId, manualResendOfDeliveryId]);
  const row = delivery.rows[0];
  for (const recipient of recipients) {
    const recipientResult = await client.query(`INSERT INTO post_event_report_delivery_recipients (organization_id,delivery_id,recipient_type,source_reference_id,email_snapshot,display_name_snapshot) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [organizationId, row.id, recipient.recipientType, recipient.sourceReferenceId, recipient.email, recipient.displayName]);
    await enqueueEmailJob({ client, jobType: EMAIL_JOB_TYPES.POST_EVENT_REPORT, recipientEmail: recipient.email, payload: { deliveryId: row.id, recipientId: recipientResult.rows[0].id }, organizationId, idempotencyKey: `post-event-report:${row.id}:${recipientResult.rows[0].id}` });
  }
  await client.query(`UPDATE post_event_report_workflows SET delivery_id = $2 WHERE id = $1 AND delivery_id IS NULL`, [workflow.id, row.id]);
  return { delivery: row, created: true };
};

const nextVersion = async (client, workflowId, snapshotId) => {
  const result = await client.query(`SELECT COALESCE(MAX(delivery_version), 0) + 1 AS version FROM post_event_report_deliveries WHERE workflow_id = $1 AND report_snapshot_id = $2`, [workflowId, snapshotId]);
  return Number(result.rows[0]?.version || 1);
};

const ensureReadyDeliveries = async ({ limit = 25 } = {}) => db.withGlobalTransaction({ actor: { type: 'worker', name: 'post-event-report-delivery' }, reason: 'ensure-post-event-report-deliveries' }, async (client) => {
  const result = await client.query(`SELECT w.*, s.id AS snapshot_id, s.event_name_snapshot AS snapshot_event_name, s.event_name_snapshot, s.organization_name_snapshot, s.timezone_snapshot, s.currency_snapshot, s.branding_snapshot, s.report_data
    FROM post_event_report_workflows w
    JOIN post_event_report_snapshots s ON s.id = w.report_snapshot_id AND s.organization_id = w.organization_id AND s.event_id = w.event_id
    JOIN events_base e ON e.id = w.event_id AND e.organization_id = w.organization_id AND e.deleted_at IS NULL
    JOIN system_feature_activation activation ON activation.feature_key = 'POST_EVENT_REPORT_AUTO_WORKFLOW'
   WHERE w.status = 'READY_TO_SEND' AND w.delivery_id IS NULL AND s.status = 'FINALIZED'
     AND e.status IN ('finished', 'completed')
     AND COALESCE(e.end_date, e.updated_at, e.created_at) >= activation.activated_at
   ORDER BY w.ready_at ASC NULLS LAST LIMIT $1 FOR UPDATE OF w SKIP LOCKED`, [limit]);
  const created = [];
  for (const workflow of result.rows) {
    const artifact = await artifactService.ensureArtifact({ organizationId: workflow.organization_id, eventId: workflow.event_id, snapshotId: workflow.report_snapshot_id });
    if (!artifact || artifact.status !== artifactService.ARTIFACT_STATUS.READY) {
      throw Object.assign(new Error('El artifact del informe todavía no está listo'), { code: 'REPORT_ARTIFACT_NOT_READY' });
    }
    workflow.artifact_id = artifact.id;
    await client.query('UPDATE post_event_report_workflows SET artifact_id = $2 WHERE id = $1 AND artifact_id IS NULL', [workflow.id, artifact.id]);
    const snapshot = { id: workflow.report_snapshot_id, eventId: workflow.event_id, event: { name: workflow.snapshot_event_name, timezone: workflow.timezone_snapshot, currency: workflow.currency_snapshot }, organizationName: workflow.organization_name_snapshot, branding: workflow.branding_snapshot || {}, report: workflow.report_data };
    created.push(await insertDelivery(client, { organizationId: workflow.organization_id, eventId: workflow.event_id, workflow, snapshot }));
  }
  return created;
});

const loadRecipientJob = async (client, { organizationId, deliveryId, recipientId }) => {
  const result = await client.query(`SELECT d.*, r.id AS recipient_id, r.email_snapshot, r.display_name_snapshot, r.status AS recipient_status, r.attempt_count AS recipient_attempt_count, r.last_error_code AS recipient_error_code, s.report_data, s.branding_snapshot, s.event_name_snapshot, s.snapshot_version, s.timezone_snapshot, s.currency_snapshot, s.status AS snapshot_status FROM post_event_report_deliveries d JOIN post_event_report_delivery_recipients r ON r.delivery_id = d.id AND r.organization_id = d.organization_id JOIN post_event_report_snapshots s ON s.id = d.report_snapshot_id AND s.organization_id = d.organization_id AND s.event_id = d.event_id WHERE d.organization_id = $1 AND d.id = $2 AND r.id = $3 AND s.status = 'FINALIZED' LIMIT 1`, [organizationId, deliveryId, recipientId]);
  return result.rows[0] || null;
};

const refreshDeliveryStatus = async (client, deliveryId, organizationId) => {
  await client.query(`UPDATE post_event_report_deliveries d SET status = CASE WHEN NOT EXISTS (SELECT 1 FROM post_event_report_delivery_recipients r WHERE r.delivery_id=d.id AND r.status <> 'SENT') THEN 'SENT' WHEN EXISTS (SELECT 1 FROM post_event_report_delivery_recipients r WHERE r.delivery_id=d.id AND r.status IN ('PENDING','SENDING')) THEN 'RETRYING' WHEN EXISTS (SELECT 1 FROM post_event_report_delivery_recipients r WHERE r.delivery_id=d.id AND r.status='DEAD') THEN 'DEAD' ELSE d.status END, sent_at = CASE WHEN NOT EXISTS (SELECT 1 FROM post_event_report_delivery_recipients r WHERE r.delivery_id=d.id AND r.status <> 'SENT') THEN COALESCE(d.sent_at,NOW()) ELSE d.sent_at END, failed_at = CASE WHEN EXISTS (SELECT 1 FROM post_event_report_delivery_recipients r WHERE r.delivery_id=d.id AND r.status='DEAD') THEN COALESCE(d.failed_at,NOW()) ELSE d.failed_at END, updated_at=NOW() WHERE d.id=$1 AND d.organization_id=$2`, [deliveryId, organizationId]);
};

const sendRecipient = async ({ organizationId, deliveryId, recipientId, job }) => {
  const material = await db.withTenantTransaction(organizationId, async (client) => {
    const row = await loadRecipientJob(client, { organizationId, deliveryId, recipientId });
    if (!row || ['SENT', 'DEAD'].includes(row.recipient_status)) return null;
    const organization = await client.query('SELECT status FROM organizations WHERE id = $1 LIMIT 1', [organizationId]);
    const eligibility = await getAutoWorkflowEligibility({ client, organizationId, eventId: row.event_id });
    const reportStillEntitled = await hasFeature(organizationId, row.event_id, 'ADVANCED_ANALYTICS', client);
    if (!eligibility.eligible || (organization.rows[0]?.status && organization.rows[0].status !== 'active') || !reportStillEntitled) {
      const reason = eligibility.eligible ? 'REPORT_DELIVERY_NOT_AVAILABLE' : eligibility.reason;
      await client.query(`UPDATE post_event_report_delivery_recipients SET status='DEAD', last_error_code=$4, next_attempt_at=NULL WHERE organization_id=$1 AND delivery_id=$2 AND id=$3`, [organizationId, deliveryId, recipientId, reason]);
      await client.query(`UPDATE post_event_report_deliveries SET status='CANCELLED', last_error_code=$3, last_error_at=NOW(), failed_at=COALESCE(failed_at,NOW()) WHERE organization_id=$1 AND id=$2`, [organizationId, deliveryId, reason]);
      return null;
    }
    const attempt = Number(job?.attempts || row.recipient_attempt_count || 0);
    await client.query(`INSERT INTO post_event_report_delivery_attempts (organization_id,delivery_id,recipient_id,attempt_number,status) VALUES ($1,$2,$3,$4,'SENDING') ON CONFLICT (delivery_id,recipient_id,attempt_number) DO NOTHING`, [organizationId, deliveryId, recipientId, Math.max(attempt, 1)]);
    await client.query(`UPDATE post_event_report_delivery_recipients SET status='SENDING', attempt_count=$4 WHERE organization_id=$1 AND delivery_id=$2 AND id=$3`, [organizationId, deliveryId, recipientId, Math.max(attempt, 1)]);
    await client.query(`UPDATE post_event_report_deliveries SET status='SENDING', started_at=COALESCE(started_at,NOW()), attempt_count=GREATEST(attempt_count,$2) WHERE organization_id=$1 AND id=$3`, [organizationId, Math.max(attempt, 1), deliveryId]);
    return { ...row, attempt: Math.max(attempt, 1), snapshot: { id: row.report_snapshot_id, eventId: row.event_id, snapshotVersion: row.snapshot_version, event: { name: row.event_name_snapshot, timezone: row.timezone_snapshot, currency: row.currency_snapshot }, branding: row.branding_snapshot || {}, report: row.report_data } };
  });
  if (!material) return { status: 'already-complete' };
  try {
    const artifact = await artifactService.ensureArtifact({ organizationId, eventId: material.event_id, snapshotId: material.report_snapshot_id });
    if (!artifact || artifact.status !== artifactService.ARTIFACT_STATUS.READY) throw Object.assign(new Error('El artifact del informe todavía no está listo'), { code: 'REPORT_ARTIFACT_NOT_READY' });
    await db.withTenantTransaction(organizationId, (client) => client.query(
      `UPDATE post_event_report_deliveries SET artifact_id = $3 WHERE organization_id = $1 AND id = $2 AND (artifact_id IS NULL OR artifact_id = $3)`,
      [organizationId, deliveryId, artifact.id],
    ));
    const email = buildEmail({ snapshot: material.snapshot, recipientName: material.display_name_snapshot });
    const artifactContent = await artifactService.readArtifactBuffer({ organizationId, eventId: material.event_id, snapshotId: material.report_snapshot_id, artifactId: artifact.id });
    if (!artifactContent) throw Object.assign(new Error('No se pudo leer el artifact del informe'), { code: 'REPORT_ARTIFACT_NOT_READY' });
    const attachments = [{ filename: `informe-post-evento-v${material.snapshot.snapshotVersion || 1}.html`, content: artifactContent.buffer, contentType: artifactContent.artifact.contentType }];
    const providerMessageId = await tenantStore.run({ organizationId, idempotencyKey: `post-event-report:${deliveryId}:${recipientId}` }, () => sendMail({ to: material.email_snapshot, subject: email.subject, text: email.text, html: email.html, attachments }));
    await db.withTenantTransaction(organizationId, async (client) => {
      await client.query(`UPDATE post_event_report_delivery_attempts SET completed_at=NOW(), status='SENT', provider_message_id=$5, provider_safe_code='ACCEPTED', duration_ms=EXTRACT(EPOCH FROM (NOW()-started_at))*1000 WHERE organization_id=$1 AND delivery_id=$2 AND recipient_id=$3 AND attempt_number=$4`, [organizationId, deliveryId, recipientId, material.attempt, providerMessageId]);
      await client.query(`UPDATE post_event_report_delivery_recipients SET status='SENT', provider_status='SENT', provider_message_id=$4, sent_at=NOW(), last_error_code=NULL WHERE organization_id=$1 AND delivery_id=$2 AND id=$3`, [organizationId, deliveryId, recipientId, providerMessageId]);
      await client.query(`UPDATE post_event_report_deliveries SET provider_message_id=COALESCE(provider_message_id,$2), last_error_code=NULL, last_error_at=NULL WHERE organization_id=$1 AND id=$3`, [organizationId, providerMessageId, deliveryId]);
      await refreshDeliveryStatus(client, deliveryId, organizationId);
    });
    return { status: 'sent', providerMessageId };
  } catch (error) {
    const terminal = material.attempt >= Number(material.max_attempts || MAX_ATTEMPTS) || ['EMAIL_RECIPIENT_REQUIRED', 'EMAIL_HEADER_INVALID', 'EMAIL_NOT_CONFIGURED', 'EMAIL_CREDENTIALS_INVALID', 'EMAIL_CREDENTIALS_MIGRATION_REQUIRED'].includes(safeErrorCode(error));
    await db.withTenantTransaction(organizationId, async (client) => {
      await client.query(`UPDATE post_event_report_delivery_attempts SET completed_at=NOW(), status=$5, provider_safe_code=$6, safe_error_code=$6, duration_ms=EXTRACT(EPOCH FROM (NOW()-started_at))*1000 WHERE organization_id=$1 AND delivery_id=$2 AND recipient_id=$3 AND attempt_number=$4`, [organizationId, deliveryId, recipientId, material.attempt, terminal ? 'DEAD' : 'FAILED', safeErrorCode(error)]);
      await client.query(`UPDATE post_event_report_delivery_recipients SET status=$4, last_error_code=$5, next_attempt_at=$6 WHERE organization_id=$1 AND delivery_id=$2 AND id=$3`, [organizationId, deliveryId, recipientId, terminal ? 'DEAD' : 'PENDING', safeErrorCode(error), new Date(Date.now() + (terminal ? 0 : backoffMs(material.attempt + 1)))]);
      await client.query(`UPDATE post_event_report_deliveries SET status=$2, next_attempt_at=$3, last_error_code=$4, last_error_at=NOW() WHERE organization_id=$1 AND id=$5`, [organizationId, terminal ? 'DEAD' : 'RETRYING', new Date(Date.now() + (terminal ? 0 : backoffMs(material.attempt + 1))), safeErrorCode(error), deliveryId]);
      await refreshDeliveryStatus(client, deliveryId, organizationId);
    });
    throw error;
  }
};

const listDeliveries = (organizationId, eventId) => db.withTenantTransaction(organizationId, async (client) => {
  const deliveries = await client.query(`SELECT d.*, (SELECT COUNT(*)::int FROM post_event_report_delivery_attempts a WHERE a.organization_id=d.organization_id AND a.delivery_id=d.id) AS history_attempt_count FROM post_event_report_deliveries d WHERE d.organization_id=$1 AND d.event_id=$2 ORDER BY d.created_at DESC`, [organizationId, eventId]);
  const output = [];
  for (const delivery of deliveries.rows) {
    const recipients = await client.query(`SELECT * FROM post_event_report_delivery_recipients WHERE organization_id=$1 AND delivery_id=$2 ORDER BY created_at ASC`, [organizationId, delivery.id]);
    output.push(serializeDelivery(delivery, recipients.rows));
  }
  return output;
});

const getDelivery = (organizationId, eventId, deliveryId) => db.withTenantTransaction(organizationId, async (client) => {
  const delivery = await client.query(`SELECT d.*, (SELECT COUNT(*)::int FROM post_event_report_delivery_attempts a WHERE a.organization_id=d.organization_id AND a.delivery_id=d.id) AS history_attempt_count FROM post_event_report_deliveries d WHERE d.organization_id=$1 AND d.event_id=$2 AND d.id=$3 LIMIT 1`, [organizationId, eventId, deliveryId]);
  if (!delivery.rows[0]) return null;
  const recipients = await client.query(`SELECT * FROM post_event_report_delivery_recipients WHERE organization_id=$1 AND delivery_id=$2 ORDER BY created_at ASC`, [organizationId, deliveryId]);
  const attempts = await client.query(`SELECT id,recipient_id,attempt_number,started_at,completed_at,status,provider,provider_message_id,provider_safe_code,retry_after_at,duration_ms,safe_error_code FROM post_event_report_delivery_attempts WHERE organization_id=$1 AND delivery_id=$2 ORDER BY attempt_number ASC`, [organizationId, deliveryId]);
  return serializeDelivery(delivery.rows[0], recipients.rows, attempts.rows);
});

const manualResend = async ({ organizationId, eventId, deliveryId, actorId }) => db.withTenantTransaction(organizationId, async (client) => {
  const original = await client.query(`SELECT d.*, w.status AS workflow_status, w.report_snapshot_id AS workflow_snapshot_id FROM post_event_report_deliveries d JOIN post_event_report_workflows w ON w.id=d.workflow_id AND w.organization_id=d.organization_id WHERE d.organization_id=$1 AND d.event_id=$2 AND d.id=$3 LIMIT 1`, [organizationId, eventId, deliveryId]);
  if (!original.rows[0]) throw new AppError('Delivery no encontrada', 404, 'NOT_FOUND');
  const last = await client.query(`SELECT created_at FROM post_event_report_deliveries WHERE organization_id=$1 AND workflow_id=$2 AND created_by_type='ADMIN' ORDER BY created_at DESC LIMIT 1`, [organizationId, original.rows[0].workflow_id]);
  if (last.rows[0] && Date.now() - new Date(last.rows[0].created_at).getTime() < RESEND_COOLDOWN_MS) throw new AppError('Debes esperar antes de solicitar otro reenvío', 429, 'REPORT_RESEND_RATE_LIMITED');
  const snapshotResult = await client.query('SELECT * FROM post_event_report_snapshots WHERE organization_id=$1 AND event_id=$2 AND id=$3 AND status=\'FINALIZED\' LIMIT 1', [organizationId, eventId, original.rows[0].report_snapshot_id]);
  const snapshotRow = snapshotResult.rows[0];
  if (!snapshotRow) throw new AppError('Snapshot del informe no encontrado', 409, 'REPORT_SNAPSHOT_NOT_FOUND');
  const snapshot = {
    id: snapshotRow.id,
    eventId: snapshotRow.event_id,
    event: { name: snapshotRow.event_name_snapshot, timezone: snapshotRow.timezone_snapshot, currency: snapshotRow.currency_snapshot },
    organizationName: snapshotRow.organization_name_snapshot,
    branding: snapshotRow.branding_snapshot || {},
    report: snapshotRow.report_data,
  };
  const artifact = await artifactService.ensureArtifact({ organizationId, eventId, snapshotId: original.rows[0].report_snapshot_id });
  if (!artifact || artifact.status !== artifactService.ARTIFACT_STATUS.READY) throw Object.assign(new Error('El artifact del informe todavía no está listo'), { code: 'REPORT_ARTIFACT_NOT_READY' });
  const workflow = { id: original.rows[0].workflow_id, report_snapshot_id: original.rows[0].report_snapshot_id, artifact_id: artifact.id };
  return insertDelivery(client, { organizationId, eventId, workflow, snapshot, actorId, manualResendOfDeliveryId: deliveryId });
});

module.exports = { DELIVERY_STATUSES, MAX_ATTEMPTS, backoffMs, serializeDelivery, ensureReadyDeliveries, sendRecipient, listDeliveries, getDelivery, manualResend, loadReadyMaterial };
