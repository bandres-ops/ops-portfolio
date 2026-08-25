const { randomUUID } = require('crypto');
const { retentionConfig: defaultConfig } = require('../config/retentionConfig');

const RETENTION_JOB_NAMES = Object.freeze([
  'retention:gps',
  'retention:scans',
  'retention:private-files',
  'retention:attendee-pii',
  'retention:medical-data',
  'retention:exports',
  'retention:audit',
]);

const HOLD_FOR = (column, type, resourceType = null) => `
  EXISTS (
    SELECT 1
    FROM retention_legal_holds h
    WHERE h.released_at IS NULL
      AND h.scope_type = '${type}'
      AND h.scope_key = (${column})::text
      ${resourceType ? `AND (h.resource_type IS NULL OR h.resource_type = '${resourceType}')` : ''}
  )`;

const holdPredicate = ({ organization = 'NULL', event = 'NULL', registration = 'NULL', attendee = 'NULL', resource = 'NULL', resourceType = null } = {}) => `(
  ${HOLD_FOR(organization, 'organization')}
  OR ${HOLD_FOR(event, 'event')}
  OR ${HOLD_FOR(registration, 'registration')}
  OR ${HOLD_FOR(attendee, 'attendee')}
  OR ${HOLD_FOR(resource, 'resource', resourceType)}
)`;

const isEligibleCandidate = ({ retentionDueAt, now = new Date(), legalHold = false }) => ({
  eligible: !legalHold && retentionDueAt != null && new Date(retentionDueAt).getTime() <= new Date(now).getTime(),
  skippedLegalHold: Boolean(legalHold),
});

const candidateQueries = ({ jobName, config, batchSize }) => {
  const limit = Number(batchSize || config.batchSize);
  const queries = {
    'retention:gps': {
      text: `SELECT sl.id, sl.event_id, sl.staff_id, sl.timestamp AS retention_reference_at,
        EXTRACT(DAY FROM NOW() - sl.timestamp)::int AS age_days
        FROM staff_locations sl JOIN events e ON e.id = sl.event_id
        WHERE e.end_date IS NOT NULL
          AND sl.timestamp < e.end_date + ($1 * INTERVAL '1 day')
          AND NOT ${holdPredicate({ organization: 'e.organization_id', event: 'sl.event_id', resource: 'sl.id', resourceType: 'staff_location' })}
        ORDER BY sl.timestamp ASC LIMIT $2`,
      params: [config.gpsDays, limit],
      holdText: `SELECT COUNT(*)::int AS count FROM staff_locations sl JOIN events e ON e.id = sl.event_id
        WHERE e.end_date IS NOT NULL AND sl.timestamp < e.end_date + ($1 * INTERVAL '1 day')
          AND ${holdPredicate({ organization: 'e.organization_id', event: 'sl.event_id', resource: 'sl.id', resourceType: 'staff_location' })}`,
      holdParams: [config.gpsDays],
    },
    'retention:scans': {
      text: `SELECT s.id, s.event_id, s.registration_id, s.scanned_at AS retention_reference_at,
        EXTRACT(DAY FROM NOW() - s.scanned_at)::int AS age_days
        FROM scans s JOIN events e ON e.id = s.event_id
        WHERE e.end_date IS NOT NULL
          AND s.scanned_at < e.end_date + ($1 * INTERVAL '1 day')
          AND NOT ${holdPredicate({ organization: 'e.organization_id', event: 's.event_id', registration: 's.registration_id', resource: 's.id', resourceType: 'scan' })}
        ORDER BY s.scanned_at ASC LIMIT $2`,
      params: [config.scansDays, limit],
      holdText: `SELECT COUNT(*)::int AS count FROM scans s JOIN events e ON e.id = s.event_id
        WHERE e.end_date IS NOT NULL AND s.scanned_at < e.end_date + ($1 * INTERVAL '1 day')
          AND ${holdPredicate({ organization: 'e.organization_id', event: 's.event_id', registration: 's.registration_id', resource: 's.id', resourceType: 'scan' })}`,
      holdParams: [config.scansDays],
    },
    'retention:private-files': {
      text: `SELECT sf.id, sf.classification, sf.created_at AS retention_reference_at,
        EXTRACT(DAY FROM NOW() - sf.created_at)::int AS age_days
        FROM stored_files sf LEFT JOIN events e ON e.id = sf.event_id
        WHERE sf.classification <> 'PUBLIC_ASSET'
          AND sf.created_at < NOW() - ($1 * INTERVAL '1 day')
          AND NOT ${holdPredicate({ organization: 'sf.organization_id', event: 'sf.event_id', registration: 'sf.registration_id', attendee: 'sf.attendee_id', resource: 'sf.id', resourceType: 'stored_file' })}
        ORDER BY sf.created_at ASC LIMIT $2`,
      params: [config.privateFilesDays, limit],
      holdText: `SELECT COUNT(*)::int AS count FROM stored_files sf
        WHERE sf.classification <> 'PUBLIC_ASSET' AND sf.created_at < NOW() - ($1 * INTERVAL '1 day')
          AND ${holdPredicate({ organization: 'sf.organization_id', event: 'sf.event_id', registration: 'sf.registration_id', attendee: 'sf.attendee_id', resource: 'sf.id', resourceType: 'stored_file' })}`,
      holdParams: [config.privateFilesDays],
    },
    'retention:exports': {
      text: `SELECT sf.id, sf.classification, sf.created_at AS retention_reference_at,
        EXTRACT(DAY FROM NOW() - sf.created_at)::int AS age_days
        FROM stored_files sf
        WHERE sf.object_key LIKE 'exports/%'
          AND sf.created_at < NOW() - ($1 * INTERVAL '1 hour')
          AND NOT ${holdPredicate({ organization: 'sf.organization_id', resource: 'sf.id', resourceType: 'export' })}
        ORDER BY sf.created_at ASC LIMIT $2`,
      params: [config.exportsHours, limit],
      holdText: `SELECT COUNT(*)::int AS count FROM stored_files sf
        WHERE sf.object_key LIKE 'exports/%' AND sf.created_at < NOW() - ($1 * INTERVAL '1 hour')
          AND ${holdPredicate({ organization: 'sf.organization_id', resource: 'sf.id', resourceType: 'export' })}`,
      holdParams: [config.exportsHours],
    },
    'retention:attendee-pii': {
      text: `SELECT r.id, r.event_id,
        (COALESCE(NULLIF(r.full_name, ''), NULL) IS NOT NULL OR COALESCE(NULLIF(r.email, ''), NULL) IS NOT NULL OR COALESCE(NULLIF(r.phone, ''), NULL) IS NOT NULL OR (r.additional_data IS NOT NULL AND r.additional_data <> '{}'::jsonb)) AS pii_present,
        (r.payment_status IS NOT NULL OR r.payment_id IS NOT NULL OR r.provider_payment_id IS NOT NULL OR r.buyer_total IS NOT NULL) AS has_payment_evidence,
        (r.qr_code IS NOT NULL OR r.qr_image_url IS NOT NULL) AS has_qr,
        EXISTS (SELECT 1 FROM stored_files sf WHERE sf.registration_id = r.id) AS has_related_files,
        e.end_date AS retention_reference_at,
        EXTRACT(DAY FROM NOW() - e.end_date)::int AS age_days
        FROM registrations_base r JOIN events e ON e.id = r.event_id
        WHERE e.end_date IS NOT NULL AND e.end_date < NOW() - ($1 * INTERVAL '1 day')
          AND NOT ${holdPredicate({ organization: 'e.organization_id', event: 'r.event_id', registration: 'r.id' })}
        ORDER BY e.end_date ASC LIMIT $2`,
      params: [config.registrationPiiDays, limit],
      holdText: `SELECT COUNT(*)::int AS count FROM registrations_base r JOIN events e ON e.id = r.event_id
        WHERE e.end_date IS NOT NULL AND e.end_date < NOW() - ($1 * INTERVAL '1 day')
          AND ${holdPredicate({ organization: 'e.organization_id', event: 'r.event_id', registration: 'r.id' })}`,
      holdParams: [config.registrationPiiDays],
    },
    'retention:audit': {
      text: `SELECT al.id, al.event_id, al.timestamp AS retention_reference_at,
        EXTRACT(DAY FROM NOW() - al.timestamp)::int AS age_days
        FROM audit_logs al
        WHERE al.timestamp < NOW() - ($1 * INTERVAL '1 day')
          AND NOT ${holdPredicate({ event: 'al.event_id', resource: 'al.id', resourceType: 'audit_log' })}
        ORDER BY al.timestamp ASC LIMIT $2`,
      params: [config.auditDays, limit],
      holdText: `SELECT COUNT(*)::int AS count FROM audit_logs al
        WHERE al.timestamp < NOW() - ($1 * INTERVAL '1 day')
          AND ${holdPredicate({ event: 'al.event_id', resource: 'al.id', resourceType: 'audit_log' })}`,
      holdParams: [config.auditDays],
    },
  };
  return queries[jobName];
};

async function collectJob({ dbClient, jobName, config = defaultConfig }) {
  if (jobName === 'retention:medical-data') {
    return {
      job: jobName,
      candidates: [],
      candidateCount: 0,
      skippedLegalHold: 0,
      requiresReview: true,
      limitation: 'FORM_FIELD_SENSITIVITY_METADATA_UNAVAILABLE',
    };
  }
  const query = candidateQueries({ jobName, config, batchSize: config.batchSize });
  if (!query) throw new Error(`Unknown retention job: ${jobName}`);
  const [candidateResult, holdResult] = await Promise.all([
    dbClient.query(query.text, query.params),
    dbClient.query(query.holdText, query.holdParams),
  ]);
  const candidates = candidateResult.rows || [];
  return {
    job: jobName,
    candidates,
    candidateCount: candidates.length,
    skippedLegalHold: Number(holdResult.rows?.[0]?.count || 0),
    requiresReview: false,
  };
}

async function runRetentionDryRun({ dbClient, config = defaultConfig, logger = null } = {}) {
  if (!dbClient || typeof dbClient.query !== 'function') throw new Error('dbClient is required');
  const runSummaries = [];
  for (const jobName of RETENTION_JOB_NAMES) {
    const summary = await collectJob({ dbClient, jobName, config });
    runSummaries.push(summary);
    logger?.info({ job: jobName, dryRun: true, candidates: summary.candidateCount, processed: 0, skippedLegalHold: summary.skippedLegalHold, errors: 0 }, 'Retention dry-run completed');
  }
  return {
    runId: randomUUID(),
    dryRun: true,
    summaries: runSummaries,
    totals: {
      candidates: runSummaries.reduce((sum, item) => sum + item.candidateCount, 0),
      processed: 0,
      skippedLegalHold: runSummaries.reduce((sum, item) => sum + item.skippedLegalHold, 0),
      errors: 0,
    },
    dataModified: false,
  };
}

module.exports = {
  RETENTION_JOB_NAMES,
  candidateQueries,
  collectJob,
  isEligibleCandidate,
  runRetentionDryRun,
};
