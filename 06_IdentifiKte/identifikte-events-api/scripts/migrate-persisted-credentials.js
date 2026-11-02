#!/usr/bin/env node
const db = require('../src/config/database');
const { migratePersistedCredentials } = require('../src/services/persistedCredentialMigrationService');

const apply = process.argv.includes('--apply');

const main = async () => {
  const stats = await db.withGlobalTransaction(
    { actor: { type: 'worker', name: 'persisted-credential-migration' }, reason: apply ? 'apply' : 'dry-run' },
    (client) => migratePersistedCredentials(client, { apply })
  );
  console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', ...stats }));
  await db.pool.end();
};

main().catch(async (error) => {
  // Report only a stable code/message. Ciphertexts and secret values are never logged.
  console.error(JSON.stringify({ status: 'failed', code: error.code || 'MIGRATION_FAILED', message: error.message }));
  await db.pool.end().catch(() => {});
  process.exitCode = 1;
});
