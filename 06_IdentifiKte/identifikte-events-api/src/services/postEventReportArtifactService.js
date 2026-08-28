'use strict';

const crypto = require('crypto');
const db = require('../config/database');
const StorageFactory = require('./storage/StorageFactory');
const { renderReportHtml } = require('./postEventReportRenderer');
const { REPORT_TEMPLATE_VERSION } = require('./postEventReportSnapshotService');

const ARTIFACT_FORMAT = 'HTML';
const ARTIFACT_CONTENT_TYPE = 'text/html; charset=utf-8';
const ARTIFACT_STATUS = Object.freeze({ PENDING: 'PENDING', GENERATING: 'GENERATING', READY: 'READY', FAILED: 'FAILED' });
const MAX_ARTIFACT_BYTES = Math.max(256 * 1024, Number(process.env.POST_EVENT_REPORT_ARTIFACT_MAX_BYTES) || 5 * 1024 * 1024);
const GENERATING_STALE_MS = Math.max(60_000, Number(process.env.POST_EVENT_REPORT_ARTIFACT_GENERATING_STALE_MS) || 15 * 60 * 1000);

const safeErrorCode = (error) => String(error?.code || error?.name || 'REPORT_ARTIFACT_GENERATION_FAILED').slice(0, 80);

const serializeArtifact = (row) => row ? ({
  id: row.id,
  organizationId: row.organization_id,
  eventId: row.event_id,
  reportSnapshotId: row.report_snapshot_id,
  format: row.format,
  templateVersion: row.template_version,
  contentType: row.content_type,
  sizeBytes: Number(row.size_bytes),
  checksum: row.checksum,
  status: row.status,
  createdAt: row.created_at,
  readyAt: row.ready_at,
  failedAt: row.failed_at,
  errorCode: row.error_code,
}) : null;

const loadSnapshot = async (client, { organizationId, eventId, snapshotId }) => {
  const result = await client.query(`
    SELECT id, organization_id, event_id, schema_version, snapshot_version, status,
           report_data, branding_snapshot, event_name_snapshot, organization_name_snapshot,
           timezone_snapshot, currency_snapshot, finalized_at
      FROM post_event_report_snapshots
     WHERE id = $1 AND organization_id = $2 AND event_id = $3 AND status = 'FINALIZED'
     LIMIT 1
  `, [snapshotId, organizationId, eventId]);
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    eventId: row.event_id,
    snapshotVersion: row.snapshot_version,
    finalizedAt: row.finalized_at,
    event: { name: row.event_name_snapshot, timezone: row.timezone_snapshot, currency: row.currency_snapshot },
    organizationName: row.organization_name_snapshot,
    branding: row.branding_snapshot || {},
    report: row.report_data,
  };
};

const loadArtifact = async (client, { organizationId, eventId, snapshotId, artifactId = null, format = ARTIFACT_FORMAT }) => {
  const params = artifactId
    ? [artifactId, organizationId, eventId, snapshotId]
    : [organizationId, eventId, snapshotId, format, REPORT_TEMPLATE_VERSION];
  const where = artifactId
    ? 'id = $1 AND organization_id = $2 AND event_id = $3 AND report_snapshot_id = $4'
    : 'organization_id = $1 AND event_id = $2 AND report_snapshot_id = $3 AND format = $4 AND template_version = $5';
  const result = await client.query(`SELECT * FROM post_event_report_artifacts WHERE ${where} LIMIT 1`, params);
  return result.rows[0] || null;
};

const storageProviderName = (storage) => {
  const configured = String(process.env.STORAGE_PROVIDER || '').trim().toLowerCase();
  if (configured) return configured;
  return storage.constructor.name.replace(/^Storage|Adapter$/g, '').toLowerCase() || 'private';
};

const artifactKey = ({ organizationId, eventId, snapshotId, artifactId }) =>
  `organizations/${organizationId}/events/${eventId}/post-event-reports/${snapshotId}/${artifactId}.html`;

const claimArtifact = async ({ organizationId, eventId, snapshotId, format = ARTIFACT_FORMAT }) => db.withTenantTransaction(organizationId, async (client) => {
  const existing = await loadArtifact(client, { organizationId, eventId, snapshotId, format });
  if (existing?.status === ARTIFACT_STATUS.READY) return { row: existing, shouldGenerate: false };
  if (existing?.status === ARTIFACT_STATUS.GENERATING
    && new Date(existing.updated_at || existing.created_at).getTime() > Date.now() - GENERATING_STALE_MS) {
    return { row: existing, shouldGenerate: false };
  }

  const snapshot = await loadSnapshot(client, { organizationId, eventId, snapshotId });
  if (!snapshot) {
    const error = new Error('Snapshot finalizado no encontrado');
    error.code = 'REPORT_SNAPSHOT_NOT_FOUND';
    throw error;
  }

  let result;
  if (existing) {
    result = await client.query(`
      UPDATE post_event_report_artifacts
         SET status = 'GENERATING', failed_at = NULL, error_code = NULL, updated_at = NOW()
       WHERE id = $1
       RETURNING *
    `, [existing.id]);
  } else {
    result = await client.query(`
      INSERT INTO post_event_report_artifacts
        (organization_id, event_id, report_snapshot_id, format, template_version, status)
      VALUES ($1, $2, $3, $4, $5, 'GENERATING')
      ON CONFLICT (report_snapshot_id, format, template_version)
      DO NOTHING
      RETURNING *
    `, [organizationId, eventId, snapshotId, format, REPORT_TEMPLATE_VERSION]);
    if (!result.rows[0]) {
      const concurrent = await loadArtifact(client, { organizationId, eventId, snapshotId, format });
      if (concurrent?.status === ARTIFACT_STATUS.READY
        || (concurrent?.status === ARTIFACT_STATUS.GENERATING
          && new Date(concurrent.updated_at || concurrent.created_at).getTime() > Date.now() - GENERATING_STALE_MS)) {
        return { row: concurrent, shouldGenerate: false };
      }
      result = await client.query(`
        UPDATE post_event_report_artifacts
           SET status = 'GENERATING', failed_at = NULL, error_code = NULL, updated_at = NOW()
         WHERE id = $1
         RETURNING *
      `, [concurrent.id]);
    }
  }
  return { row: result.rows[0], snapshot, shouldGenerate: true };
});

const markFailed = async ({ organizationId, artifactId, error }) => db.withTenantTransaction(organizationId, async (client) => {
  const result = await client.query(`
    UPDATE post_event_report_artifacts
       SET status = 'FAILED', failed_at = NOW(), error_code = $3, updated_at = NOW()
     WHERE id = $1 AND organization_id = $2 AND status = 'GENERATING'
     RETURNING *
  `, [artifactId, organizationId, safeErrorCode(error)]);
  return result.rows[0] || null;
});

const ensureArtifact = async ({ organizationId, eventId, snapshotId, format = ARTIFACT_FORMAT }) => {
  if (format !== ARTIFACT_FORMAT) {
    const error = new Error(`Unsupported post-event report artifact format: ${format}`);
    error.code = 'REPORT_ARTIFACT_FORMAT_UNSUPPORTED';
    throw error;
  }

  const claim = await claimArtifact({ organizationId, eventId, snapshotId, format });
  if (!claim.shouldGenerate) return serializeArtifact(claim.row);

  const storage = StorageFactory.getInstance();
  const key = artifactKey({ organizationId, eventId, snapshotId, artifactId: claim.row.id });
  try {
    const html = renderReportHtml(claim.snapshot);
    const buffer = Buffer.from(html, 'utf8');
    if (buffer.byteLength > MAX_ARTIFACT_BYTES) {
      const error = new Error('El informe renderizado supera el tamaño máximo permitido');
      error.code = 'REPORT_ARTIFACT_TOO_LARGE';
      throw error;
    }
    const checksum = crypto.createHash('sha256').update(buffer).digest('hex');
    await storage.uploadBuffer(buffer, key, ARTIFACT_CONTENT_TYPE);
    const ready = await db.withTenantTransaction(organizationId, async (client) => {
      const result = await client.query(`
        UPDATE post_event_report_artifacts
           SET storage_provider = $2, storage_key = $3, content_type = $4,
               size_bytes = $5, checksum = $6, status = 'READY', ready_at = NOW(), updated_at = NOW()
         WHERE id = $1 AND organization_id = $7 AND event_id = $8 AND report_snapshot_id = $9
           AND status = 'GENERATING'
         RETURNING *
      `, [claim.row.id, storageProviderName(storage), key, ARTIFACT_CONTENT_TYPE, buffer.byteLength, checksum, organizationId, eventId, snapshotId]);
      return result.rows[0] || null;
    });
    if (!ready) {
      const error = new Error('El artifact perdió su claim de generación');
      error.code = 'REPORT_ARTIFACT_CLAIM_LOST';
      throw error;
    }
    return serializeArtifact(ready);
  } catch (error) {
    await markFailed({ organizationId, artifactId: claim.row.id, error });
    throw error;
  }
};

const getArtifact = ({ organizationId, eventId, snapshotId, artifactId }) => db.withTenantTransaction(organizationId, async (client) => {
  const row = await loadArtifact(client, { organizationId, eventId, snapshotId, artifactId });
  return serializeArtifact(row);
});

const getArtifactStream = async ({ organizationId, eventId, snapshotId, artifactId }) => db.withTenantTransaction(organizationId, async (client) => {
  const row = await loadArtifact(client, { organizationId, eventId, snapshotId, artifactId });
  if (!row || row.status !== ARTIFACT_STATUS.READY || !row.storage_key) return null;
  return { artifact: serializeArtifact(row), storageKey: row.storage_key };
}).then(async (loaded) => loaded
  ? { artifact: loaded.artifact, stream: await StorageFactory.getInstance().getStream(loaded.storageKey) }
  : null);
const readArtifactBuffer = async ({ organizationId, eventId, snapshotId, artifactId }) => {
  const loaded = await getArtifactStream({ organizationId, eventId, snapshotId, artifactId });
  if (!loaded) return null;
  const chunks = [];
  for await (const chunk of loaded.stream) chunks.push(chunk);
  return { artifact: loaded.artifact, buffer: Buffer.concat(chunks) };
};

module.exports = {
  ARTIFACT_FORMAT,
  ARTIFACT_CONTENT_TYPE,
  ARTIFACT_STATUS,
  MAX_ARTIFACT_BYTES,
  REPORT_TEMPLATE_VERSION,
  artifactKey,
  serializeArtifact,
  ensureArtifact,
  getArtifact,
  getArtifactStream,
  readArtifactBuffer,
};
