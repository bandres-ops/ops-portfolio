const fs = require('node:fs');
const { isIP } = require('node:net');
const { assertSafeRestoreTarget } = require('../../06_IdentifiKte/identifikte-events-api/scripts/postgres-restore-test');
const REPOSITORY = 'bandres-ops/ops-portfolio';
const REF = 'refs/heads/main';
const PREFIX = 'identifikte-backup-';
const KEY_PATTERN = /^identifikte-backup-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z(?:-\d+-\d+)?\.dump$/;
const authorized = (env) => env.GITHUB_REPOSITORY === REPOSITORY && env.GITHUB_REF === REF
  && ['schedule', 'workflow_dispatch'].includes(env.GITHUB_EVENT_NAME);
function validate(mode, env) {
  if (!['backup', 'restore'].includes(mode)) throw new Error('Expected backup or restore mode');
  if (!authorized(env) || (mode === 'restore' && env.GITHUB_EVENT_NAME !== 'workflow_dispatch')) throw new Error('Repository, branch or event is not authorized for Identifikte backups');
  if (env.GITHUB_EVENT_NAME === 'workflow_dispatch' && !['true', 'false'].includes(env.VALIDATION_ONLY)) throw new Error('validation_only must be an explicit boolean');
  for (const name of ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'R2_ACCOUNT_ID', 'BUCKET_NAME']) {
    if (!env[name]?.trim()) throw new Error(`Missing Identifikte configuration: ${name}`);
  }
  if (!/^[a-f0-9]{32}$/.test(env.R2_ACCOUNT_ID)) throw new Error('R2_ACCOUNT_ID must be a Cloudflare account ID');
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(env.BUCKET_NAME)) throw new Error('BUCKET_NAME must be a valid private R2 bucket name');
  if (env.R2_ENDPOINT !== `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`) throw new Error('R2 endpoint does not match the configured Cloudflare account');
  if (mode === 'backup') {
    let url;
    try { url = new URL(env.BACKUP_DATABASE_URL); } catch { throw new Error('BACKUP_DATABASE_URL must be a valid PostgreSQL URL'); }
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.username || !url.password || url.pathname.length < 2
      || !['require', 'verify-ca', 'verify-full'].includes(url.searchParams.get('sslmode'))
      || isIP(url.hostname.replace(/^\[|\]$/g, '')) || !url.hostname.includes('.') || url.hostname.endsWith('.localhost')) {
      throw new Error('BACKUP_DATABASE_URL requires a remote PostgreSQL database, credentials and sslmode=require or stricter');
    }
  } else {
    // Validate the existing restore guard without opening a connection or restoring.
    const current = process.env;
    try { process.env = { ...env }; assertSafeRestoreTarget(env.RESTORE_DATABASE_URL); } finally { process.env = current; }
    if (env.REQUESTED_BACKUP_KEY && !KEY_PATTERN.test(env.REQUESTED_BACKUP_KEY)) throw new Error('backup_key must be an Identifikte dump key; paths and other project keys are forbidden');
  }
  const performOperation = env.GITHUB_EVENT_NAME === 'schedule' || env.VALIDATION_ONLY === 'false';
  let filename = '';
  if (performOperation && mode === 'backup') {
    if (!/^\d+$/.test(env.GITHUB_RUN_ID || '') || !/^[1-9]\d*$/.test(env.GITHUB_RUN_ATTEMPT || '')) throw new Error('A GitHub run ID and attempt are required for a unique backup key');
    filename = `${PREFIX}${new Date().toISOString().replace(/\.\d{3}Z$/, 'Z').replace(/:/g, '-')}-${env.GITHUB_RUN_ID}-${env.GITHUB_RUN_ATTEMPT}.dump`;
  }
  return { performOperation, filename };
}
if (require.main === module) {
  try {
    const result = validate(process.argv[2], process.env);
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `perform_operation=${result.performOperation}\nfilename=${result.filename}\n`);
    console.log(result.performOperation ? 'IDENTIFIKTE_BACKUP_CONFIG_VALID: operation enabled' : 'IDENTIFIKTE_BACKUP_CONFIG_VALID: validation only; no dump, upload or restore');
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { validate, authorized, KEY_PATTERN };
