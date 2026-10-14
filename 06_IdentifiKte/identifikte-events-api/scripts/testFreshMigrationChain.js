'use strict';

const { spawnSync } = require('node:child_process');
const { Client } = require('pg');
const { validateTestDatabaseTarget } = require('./testDatabaseSafety');
const { evaluateHistory, readCatalog } = require('./upgrade-preflight');

const EXPECTED_DATABASE = 'identifikte_ephemeral_ci_migration_test';
const EXPECTED_TARGET = Object.freeze({
  host: '127.0.0.1',
  port: '5432',
  database: EXPECTED_DATABASE,
  user: 'testuser',
});

const assertExpectedTarget = () => {
  if (process.env.DATABASE_URL !== process.env.TEST_DATABASE_URL) {
    throw new Error('Fresh migration test requires DATABASE_URL to exactly match TEST_DATABASE_URL.');
  }

  const target = validateTestDatabaseTarget(process.env, {
    allowedDatabaseNames: new Set([EXPECTED_DATABASE]),
  });

  if (Object.entries(EXPECTED_TARGET).some(([key, value]) => target[key] !== value)) {
    throw new Error('Fresh migration test refused a target outside its fixed local ephemeral database.');
  }

  return target;
};

const inspectFreshDatabase = async () => {
  const client = new Client({ connectionString: process.env.TEST_DATABASE_URL });
  try {
    await client.connect();
    const identity = await client.query(`
      SELECT current_database() AS database, current_user AS username,
             to_regclass('public.schema_migrations') AS migration_table
    `);
    const publicTables = await client.query(`
      SELECT count(*)::int AS count
      FROM pg_class relation
      JOIN pg_namespace namespace ON namespace.oid = relation.relnamespace
      WHERE namespace.nspname = 'public' AND relation.relkind IN ('r', 'p', 'v', 'm')
    `);

    if (identity.rows[0].database !== EXPECTED_DATABASE
        || identity.rows[0].username !== EXPECTED_TARGET.user
        || identity.rows[0].migration_table !== null
        || publicTables.rows[0].count !== 0) {
      throw new Error('Fresh migration test requires a newly created empty PostgreSQL database.');
    }
  } finally {
    await client.end();
  }
};

const applyFreshMigrationChain = () => {
  const result = spawnSync(process.execPath, ['scripts/migrate.js', 'up'], {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Migration command exited with status ${result.status}.`);
};

const validateCompletedChain = async () => {
  const client = new Client({ connectionString: process.env.TEST_DATABASE_URL });
  try {
    await client.connect();
    const { rows } = await client.query(
      'SELECT version, name, checksum, applied_at FROM public.schema_migrations ORDER BY version'
    );
    const catalog = await readCatalog();
    const result = evaluateHistory({
      databaseUrl: process.env.TEST_DATABASE_URL,
      rows,
      catalog,
    });

    if (rows.length !== catalog.length || result.pending.length !== 0) {
      throw new Error(`Fresh migration chain incomplete: ${rows.length}/${catalog.length} applied.`);
    }
    if (!result.migration0044.present || !result.migration0044.applied) {
      throw new Error('Fresh migration chain did not apply historical migration 0044.');
    }

    const target = assertExpectedTarget();
    console.log(
      `Fresh migration chain PASS: ${rows.length}/${catalog.length}; pending=0; `
      + `0044=applied; target=${target.host}:${target.port}/${target.database}`
    );
  } finally {
    await client.end();
  }
};

const main = async () => {
  const target = assertExpectedTarget();
  await inspectFreshDatabase();
  console.log(`Confirmed empty ephemeral PostgreSQL target ${target.host}:${target.port}/${target.database}.`);
  applyFreshMigrationChain();
  await validateCompletedChain();
};

main().catch((error) => {
  console.error(`Fresh migration chain failed: ${error.message}`);
  process.exitCode = 1;
});
