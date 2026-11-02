const env = require('./env');

// GPS/files/PII/exports remain review-only until their policies are approved.
// Scan and audit minimums mirror docs/legal/retencion_datos.md and cannot be
// shortened through environment configuration.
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
