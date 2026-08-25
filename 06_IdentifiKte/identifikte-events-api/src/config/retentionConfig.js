const env = require('./env');

// These are technical defaults for candidate analysis, not legal retention advice.
// Real actions are intentionally not implemented in this phase.
const retentionConfig = Object.freeze({
  enabled: env.RETENTION_ENABLED,
  dryRun: env.RETENTION_DRY_RUN,
  batchSize: env.RETENTION_BATCH_SIZE,
  gpsDays: env.RETENTION_GPS_DAYS,
  scansDays: env.RETENTION_SCANS_DAYS,
  privateFilesDays: env.RETENTION_PRIVATE_FILES_DAYS,
  registrationPiiDays: env.RETENTION_REGISTRATION_PII_DAYS,
  exportsHours: env.RETENTION_EXPORTS_HOURS,
  auditDays: env.RETENTION_AUDIT_DAYS,
});

module.exports = { retentionConfig };
