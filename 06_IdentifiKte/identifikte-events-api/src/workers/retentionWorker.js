require('dotenv').config();

const db = require('../config/database');
const { logger } = require('../config/logger');
const { retentionConfig } = require('../config/retentionConfig');
const { runWithGlobalContext } = require('../middleware/tenantContext');
const { runRetentionDryRun, runRetentionExecution } = require('../services/retentionService');

const hasDryRunFlag = process.argv.includes('--dry-run');

const runRetentionOnce = async ({ dbClient = db, config = retentionConfig, log = logger } = {}) => {
  if (!config.enabled && !hasDryRunFlag) {
    return { status: 'disabled', dryRun: Boolean(config.dryRun), dataModified: false };
  }

  const dryRun = hasDryRunFlag || config.dryRun;
  const summary = dryRun
    ? await runRetentionDryRun({ dbClient, config, logger: log })
    : await runRetentionExecution({ dbClient, config, logger: log });
  log.info({
    job: 'retention:all',
    dryRun,
    candidates: summary.totals.candidates,
    selected: summary.totals.selected,
    affected: summary.totals.affected,
    processed: summary.totals.processed,
    batches: summary.totals.batches || 0,
    skippedLegalHold: summary.totals.skippedLegalHold,
    errors: summary.totals.errors,
  }, dryRun ? 'Retention dry-run completed; no data modified' : 'Retention execution completed');
  return { status: 'completed', ...summary };
};

const main = async () => {
  const executionDryRun = hasDryRunFlag || retentionConfig.dryRun;
  const result = await runWithGlobalContext(
    { actor: { type: 'worker', name: 'retention' }, reason: executionDryRun ? 'retention-dry-run' : 'retention-execution' },
    () => runRetentionOnce()
  );
  if (result.status === 'disabled') {
    logger.info({ job: 'retention:all', dryRun: true, candidates: 0, processed: 0, skippedLegalHold: 0, errors: 0 }, 'Retention worker disabled');
  } else {
    const byJob = Object.fromEntries(result.summaries.map((summary) => [summary.job, summary]));
    console.log(`GPS candidates: ${byJob['retention:gps']?.candidateCount || 0} (review only: GPS policy pending)`);
    console.log(`Scan candidates: ${byJob['retention:scans']?.candidateCount || 0}; affected: ${byJob['retention:scans']?.affectedCount || 0}; processed: ${byJob['retention:scans']?.processedCount || 0}`);
    console.log(`Private files candidates: ${byJob['retention:private-files']?.candidateCount || 0}`);
    console.log(`PII candidates: ${byJob['retention:attendee-pii']?.candidateCount || 0}`);
    console.log(`Legal holds skipped: ${result.totals.skippedLegalHold}`);
    console.log(`TOTAL candidates: ${result.totals.candidates}`);
    console.log(result.dryRun ? 'NO DATA MODIFIED' : `TOTAL processed: ${result.totals.processed}`);
  }
};

if (require.main === module) {
  main().catch((error) => {
    logger.error({ err: error }, 'Retention worker failed');
    process.exitCode = 1;
  });
}

module.exports = { runRetentionOnce };
