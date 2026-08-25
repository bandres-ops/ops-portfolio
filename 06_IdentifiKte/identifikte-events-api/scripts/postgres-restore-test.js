#!/usr/bin/env node

const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { verifyBackup } = require('./postgres-backup-verify');

const REQUIRED_CONFIRMATION = 'RESTORE_TO_TEMPORARY_DB';
const REQUIRED_TABLES = [
  'organizations',
  'events',
  'registrations',
  'users',
  'plans',
  'schema_migrations',
];

const parseArgs = (args) => {
  const result = {};
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--backup') result.backup = args[++index];
    else if (args[index] === '--checksum') result.checksum = args[++index];
  }
  return result;
};

const assertSafeRestoreTarget = (targetUrl) => {
  if (!targetUrl) throw new Error('RESTORE_DATABASE_URL is required');
  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch {
    throw new Error('Refusing restore: RESTORE_DATABASE_URL must be a valid PostgreSQL URL');
  }

  const protectedUrls = [
    process.env.DATABASE_URL,
    process.env.PRODUCTION_DATABASE_URL,
    process.env.PRIMARY_DATABASE_URL,
  ].filter(Boolean);
  if (protectedUrls.some((protectedUrl) => protectedUrl === targetUrl)) {
    throw new Error('Refusing restore: target matches a protected production database URL');
  }
  if (process.env.RESTORE_TARGET_ENV !== 'test') {
    throw new Error('Refusing restore: RESTORE_TARGET_ENV must be test');
  }
  if (process.env.RESTORE_CONFIRMATION !== REQUIRED_CONFIRMATION) {
    throw new Error(`Refusing restore: set RESTORE_CONFIRMATION=${REQUIRED_CONFIRMATION}`);
  }

  const databaseName = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  if (!/(test|restore|sandbox|temporary|temp)/i.test(databaseName)) {
    throw new Error('Refusing restore: database name must identify a temporary/test target');
  }
};

const run = (executable, args) => {
  const result = spawnSync(executable, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${executable} failed with exit code ${result.status}`);
  return result.stdout || '';
};

const validateSchema = (databaseUrl) => {
  const psql = process.env.PSQL_PATH || 'psql';
  const query = `SELECT CASE WHEN bool_and(to_regclass(format('public.%s', table_name)) IS NOT NULL) THEN 'SCHEMA_OK' ELSE 'SCHEMA_INCOMPLETE' END
    FROM (VALUES ${REQUIRED_TABLES.map((table) => `('${table}')`).join(',')}) AS required(table_name);`;
  const output = run(psql, ['--no-psqlrc', '--set', 'ON_ERROR_STOP=1', '--tuples-only', '--command', query, databaseUrl]).trim();
  if (output !== 'SCHEMA_OK') throw new Error('Restored database is missing required schema objects');
};

const main = async () => {
  const { backup, checksum } = parseArgs(process.argv.slice(2));
  if (!backup) throw new Error('Usage: node scripts/postgres-restore-test.js --backup <backup.dump>');

  const targetUrl = process.env.RESTORE_DATABASE_URL;
  assertSafeRestoreTarget(targetUrl);
  const verification = await verifyBackup(backup, checksum || `${backup}.sha256`);

  const pgRestore = process.env.PG_RESTORE_PATH || 'pg_restore';
  run(pgRestore, [
    '--exit-on-error',
    '--clean',
    '--if-exists',
    '--no-owner',
    '--no-privileges',
    '--dbname',
    targetUrl,
    backup,
  ]);
  validateSchema(targetUrl);

  console.log(JSON.stringify({ backup: path.basename(backup), bytes: verification.bytes, status: 'RESTORE_OK' }));
};

if (require.main === module) {
  main().catch((error) => {
    console.error(`Restore test failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { REQUIRED_CONFIRMATION, REQUIRED_TABLES, assertSafeRestoreTarget, validateSchema };
