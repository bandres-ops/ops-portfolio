const crypto = require('crypto');
const db = require('../config/database');
const contractService = require('./postEventReportContractService');
const { resolveEffectiveBranding } = require('./brandingResolver');
const { hasFeature } = require('./billing/featureEntitlementService');
const { AppError } = require('../middleware/errorHandler');

const SNAPSHOT_STATUS = 'FINALIZED';
const REPORT_TEMPLATE_VERSION = 'post-event-report-template.v1';

const serializeSnapshot = (row) => ({
  id: row.id,
  eventId: row.event_id,
  schemaVersion: row.schema_version,
  snapshotVersion: row.snapshot_version,
  status: row.status,
  sourceCutoffAt: row.source_cutoff_at,
  compiledAt: row.compiled_at,
  finalizedAt: row.finalized_at,
  operationalSummarySnapshotId: row.operational_summary_snapshot_id,
  operationalSummaryVersion: row.operational_summary_version,
  qualityStatus: row.quality_status,
  qualityMetadata: row.quality_metadata || {},
  event: { name: row.event_name_snapshot, timezone: row.timezone_snapshot, currency: row.currency_snapshot },
  organizationName: row.organization_name_snapshot,
  branding: row.branding_snapshot || {},
  createdByType: row.created_by_type,
  createdAt: row.created_at,
});

const safeSnapshot = (row) => (row ? { ...serializeSnapshot(row), report: row.report_data } : null);

const loadBranding = async (client, organizationId, eventId) => {
  const result = await client.query(`
    SELECT e.id, e.name, e.settings, o.name AS organization_name, o.logo_url, o.branding
      FROM events_base e
      JOIN organizations o ON o.id = e.organization_id
     WHERE e.id = $1 AND e.organization_id = $2 AND e.deleted_at IS NULL
     LIMIT 1
  `, [eventId, organizationId]);
  const row = result.rows[0];
  if (!row) throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
  const event = { ...row, settings: row.settings || {} };
  const whiteLabel = await hasFeature(organizationId, eventId, 'WHITE_LABEL', client);
  const branding = resolveEffectiveBranding({
    organization: { name: row.organization_name, logo_url: row.logo_url, branding: row.branding || {} },
    event,
    capabilities: { whiteLabel },
  });
  return {
    source: branding.source,
    logo: branding.logo,
    logoAlt: branding.logoAlt,
    visualImage: branding.visualImage,
    theme: branding.theme,
    organizationName: branding.organizationName,
    eventName: branding.eventName,
    brandingOwnerName: branding.brandingOwnerName,
  };
};

const assertContract = (contract) => {
  if (!contract || contract.schemaVersion !== contractService.REPORT_SCHEMA_VERSION) {
    throw new AppError('Contrato de reporte inválido', 500, 'REPORT_CONTRACT_INVALID');
  }
  if (contract.readiness?.status !== 'READY') {
    throw new AppError('El informe post-evento todavía no está listo', 409, 'POST_EVENT_REPORT_NOT_READY', { readiness: contract.readiness });
  }
};

const hashGeneration = ({ eventId, schemaVersion, sourceCutoffAt, operationalSummarySnapshotId, snapshotVersion }) => crypto
  .createHash('sha256')
  .update([eventId, schemaVersion, sourceCutoffAt, operationalSummarySnapshotId || '', snapshotVersion].join('|'))
  .digest('hex');

const generateSnapshot = async ({ organizationId, eventId, actorId = null, force = false }) => {
  const contract = await contractService.getPostEventReportContract({ organizationId, eventId });
  assertContract(contract);
  const branding = await db.withTenantTransaction(organizationId, (client) => loadBranding(client, organizationId, eventId));
  const sourceCutoffAt = contract.operations?.sourceCutoffAt || contract.sourceCutoffAt;
  return db.withTenantTransaction(organizationId, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`post-event-report:${organizationId}:${eventId}`]);
    const currentResult = await client.query(`
      SELECT * FROM post_event_report_snapshots
       WHERE organization_id = $1 AND event_id = $2 AND status = 'FINALIZED' AND superseded_at IS NULL
       ORDER BY snapshot_version DESC LIMIT 1
    `, [organizationId, eventId]);
    const current = currentResult.rows[0] || null;
    if (current && !force) return safeSnapshot(current);
    const nextVersion = (current?.snapshot_version || 0) + 1;
    const generationKey = hashGeneration({ eventId, schemaVersion: contract.schemaVersion, sourceCutoffAt, operationalSummarySnapshotId: contract.operations?.snapshotId, snapshotVersion: nextVersion });
    // report_data is the canonical Part 1 contract. Branding is stored in its
    // dedicated immutable column so the renderer receives one stable snapshot
    // without duplicating presentation metadata inside the data contract.
    const data = contract;
    if (current) {
      await client.query(`UPDATE post_event_report_snapshots SET superseded_at = NOW() WHERE id = $1`, [current.id]);
    }
    const insert = await client.query(`
      INSERT INTO post_event_report_snapshots (
        organization_id, event_id, schema_version, snapshot_version, status,
        source_cutoff_at, compiled_at, finalized_at,
        operational_summary_snapshot_id, operational_summary_version, operational_summary_finalized_at,
        report_data, quality_status, quality_metadata,
        event_name_snapshot, organization_name_snapshot, timezone_snapshot, currency_snapshot,
        branding_snapshot, created_by_type, created_by_id, supersedes_snapshot_id
      ) VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW(), $7, $8, $9, $10::jsonb, $11, $12::jsonb, $13, $14, $15, $16, $17::jsonb, 'ADMIN', $18, $19)
      RETURNING *
    `, [
      organizationId, eventId, contract.schemaVersion, nextVersion, SNAPSHOT_STATUS,
      sourceCutoffAt, contract.operations?.snapshotId || null, contract.operations?.snapshotVersion || null,
      contract.operations?.finalizedAt || null, JSON.stringify(data), contract.dataQuality.status,
      JSON.stringify({ generationKey, sections: contract.dataQuality.sections }), contract.event.name,
      contract.event.organizationName, contract.event.timezone, contract.event.currency, JSON.stringify(branding), actorId, current?.id || null,
    ]);
    return safeSnapshot(insert.rows[0]);
  });
};

const listSnapshots = (organizationId, eventId) => db.withTenantTransaction(organizationId, async (client) => {
  const result = await client.query(`SELECT * FROM post_event_report_snapshots WHERE organization_id = $1 AND event_id = $2 ORDER BY snapshot_version DESC`, [organizationId, eventId]);
  return result.rows.map(serializeSnapshot);
});

const getSnapshot = (organizationId, eventId, snapshotId) => db.withTenantTransaction(organizationId, async (client) => {
  const result = await client.query(`SELECT * FROM post_event_report_snapshots WHERE organization_id = $1 AND event_id = $2 AND id = $3 LIMIT 1`, [organizationId, eventId, snapshotId]);
  return safeSnapshot(result.rows[0]);
});

module.exports = { SNAPSHOT_STATUS, REPORT_TEMPLATE_VERSION, serializeSnapshot, generateSnapshot, listSnapshots, getSnapshot };
