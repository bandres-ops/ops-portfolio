#!/usr/bin/env node
const db = require('../src/config/database');
const { migrateMfaSecrets } = require('../src/services/mfaSecretMigrationService');

const apply = process.argv.includes('--apply');
const main = async () => {
  const stats = await db.withGlobalTransaction(
    { actor: { type: 'worker', name: 'mfa-secret-migration' }, reason: apply ? 'apply' : 'dry-run' },
    (client) => migrateMfaSecrets(client, { apply })
  );
  console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', ...stats }));
  await db.pool.end();
};
main().catch(async (error) => {
  console.error(JSON.stringify({ status: 'failed', code: error.code || 'MFA_MIGRATION_FAILED', message: error.message }));
  await db.pool.end().catch(() => {});
  process.exitCode = 1;
});
