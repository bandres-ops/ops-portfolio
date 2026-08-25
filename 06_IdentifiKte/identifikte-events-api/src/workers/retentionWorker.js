require('dotenv').config();

const db = require('../config/database');
const { logger } = require('../config/logger');
const { retentionConfig } = require('../config/retentionConfig');
const { runWithGlobalContext } = require('../middleware/tenantContext');
const { runRetentionDryRun } = require('../services/retentionService');

const hasDryRunFlag = process.argv.includes('--dry-run');

const runRetentionOnce = async ({ dbClient = db, config = retentionConfig, log = logger } = {}) => {
  if (!config.dryRun) {
    throw new Error('Retention actions are not implemented; RETENTION_DRY_RUN must remain true');
  }
  if (!config.enabled && !hasDryRunFlag) {
    return { status: 'disabled', dryRun: true, dataModified: false };
  }

  const summary = await runRetentionDryRun({ dbClient, config, logger: log });
  log.info({
    job: 'retention:all',
    dryRun: true,
    candidates: summary.totals.candidates,
    processed: 0,
    skippedLegalHold: summary.totals.skippedLegalHold,
    errors: summary.totals.errors,
  }, 'Retention dry-run completed; no data modified');
  return { status: 'completed', ...summary };
};

const main = async () => {
  const result = await runWithGlobalContext(
    { actor: { type: 'worker', name: 'retention' }, reason: 'retention-dry-run' },
    () => runRetentionOnce()
  );
  if (result.status === 'disabled') {
    logger.info({ job: 'retention:all', dryRun: true, candidates: 0, processed: 0, skippedLegalHold: 0, errors: 0 }, 'Retention worker disabled');
  } else {
    const byJob = Object.fromEntries(result.summaries.map((summary) => [summary.job, summary]));
    console.log(`GPS candidates: ${byJob['retention:gps']?.candidateCount || 0}`);
    console.log(`Scan candidates: ${byJob['retention:scans']?.candidateCount || 0}`);
    console.log(`Private files candidates: ${byJob['retention:private-files']?.candidateCount || 0}`);
    console.log(`PII candidates: ${byJob['retention:attendee-pii']?.candidateCount || 0}`);
    console.log(`Legal holds skipped: ${result.totals.skippedLegalHold}`);
    console.log(`TOTAL candidates: ${result.totals.candidates}`);
    console.log('NO DATA MODIFIED');
  }
};

if (require.main === module) {
  main().catch((error) => {
    logger.error({ err: error }, 'Retention dry-run failed');
    process.exitCode = 1;
  });
}

module.exports = { runRetentionOnce };
