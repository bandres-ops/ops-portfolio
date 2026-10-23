'use strict';

const { spawnSync } = require('node:child_process');
const { Client } = require('pg');
const { validateTestDatabaseTarget } = require('./testDatabaseSafety');

const EXPECTED_DATABASE = 'identifikte_ephemeral_release_history_0128_test';
const MIGRATION_STOP = '0128_mercadopago_financial_hardening';

const assertTarget = () => {
  if (process.env.DATABASE_URL !== process.env.TEST_DATABASE_URL) {
    throw new Error('Migration history test requires DATABASE_URL to match TEST_DATABASE_URL.');
  }
  const target = validateTestDatabaseTarget(process.env, {
    allowedDatabaseNames: new Set([EXPECTED_DATABASE]),
  });
  if (target.host !== '127.0.0.1' || target.port !== '5433' || target.database !== EXPECTED_DATABASE) {
    throw new Error('Migration history test refused a target outside its fixed local ephemeral database.');
  }
};

const runMigration = (stopBefore = null) => {
  const env = { ...process.env };
  if (stopBefore) env.TEST_MIGRATION_STOP_BEFORE = stopBefore;
  else delete env.TEST_MIGRATION_STOP_BEFORE;
  const result = spawnSync(process.execPath, ['scripts/migrate.js', 'up'], {
    cwd: process.cwd(),
    env,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Migration command exited with status ${result.status}.`);
};

const main = async () => {
  assertTarget();
  const client = new Client({ connectionString: process.env.TEST_DATABASE_URL });
  await client.connect();
  try {
    const current = await client.query(`
      SELECT to_regclass('public.schema_migrations') AS migration_table,
             (SELECT count(*)::int FROM pg_class relation
               JOIN pg_namespace namespace ON namespace.oid = relation.relnamespace
               WHERE namespace.nspname = 'public' AND relation.relkind IN ('r', 'p', 'v', 'm')) AS public_objects
    `);
    if (current.rows[0].migration_table || current.rows[0].public_objects !== 0) {
      throw new Error('Migration history test requires its dedicated local database to be empty.');
    }
  } finally {
    await client.end();
  }

  runMigration(MIGRATION_STOP);
  const { createTestStorageDirectory, removeTestStorageDirectory } = require('../tests/testStorage');
  const storageRoot = createTestStorageDirectory();
  process.env.STORAGE_LOCAL_DIR = storageRoot;
  const helpers = require('../tests/integration/helpers');
  const testDb = require('../tests/integration/testDatabase');
  let fixtures;
  try {
    const migrationState = await testDb.query(
      "SELECT count(*)::int AS count FROM schema_migrations WHERE version = '0127_attendance_control_incidents'"
    );
    if (migrationState.rows[0]?.count !== 1) {
      throw new Error('Expected database at migration 0127 before adding synthetic historical rows.');
    }

    fixtures = await helpers.seedBaseFixtures();
    const organizationId = fixtures.paidEvent.organization_id;
    const registrationId = fixtures.pendingRegistration.id;
    const eventId = fixtures.paidEvent.id;

    await testDb.query(
      `UPDATE registrations_base
       SET payment_status = 'paid', provider_preference_id = 'legacy-preference-0128',
           provider_payment_id = 'legacy-payment-0128'
       WHERE id = $1`,
      [registrationId]
    );
    await testDb.query(
      `INSERT INTO payment_provider_snapshots
         (organization_id, registration_id, provider_payment_id, provider_status, amount,
          currency, processor_fee, net_received_amount, snapshot_hash)
       VALUES ($1, $2, 'legacy-payment-0128', 'approved', 1500.00, 'ARS', 75.00, 1425.00, $3)`,
      [organizationId, registrationId, 'a'.repeat(64)]
    );
    await testDb.query(
      `INSERT INTO financial_ledger_entries
         (organization_id, event_id, registration_id, provider, provider_payment_id,
          currency, amount, platform_fee, processor_fee, entry_type, status, idempotency_key)
       VALUES ($1, $2, $3, 'mercadopago', 'legacy-payment-0128', 'ARS', 1500.00,
               120.00, 75.00, 'payment_approved', 'posted', 'history-payment-0128'),
              ($1, $2, $3, 'mercadopago', 'legacy-payment-0128', 'ARS', -100.00,
               -8.00, NULL, 'refund', 'posted', 'history-refund-0128')`,
      [organizationId, eventId, registrationId]
    );
    await testDb.query(
      `INSERT INTO subscriptions (organization_id, plan_id)
       SELECT $1, id FROM plans WHERE plan_code = 'standard'`,
      [organizationId]
    );

    runMigration();

    const preserved = await testDb.query(`
      SELECT r.provider_preference_id, r.provider_payment_id,
             s.amount::text AS snapshot_amount, s.processor_fee::text AS snapshot_processor_fee,
             (SELECT count(*)::int FROM financial_ledger_entries l
               WHERE l.registration_id = r.id AND l.idempotency_key IN ('history-payment-0128', 'history-refund-0128')) AS ledger_rows,
             (SELECT count(*)::int FROM financial_ledger_entries l
               WHERE l.registration_id = r.id AND l.entry_type = 'refund') AS refunds,
             sub.provider_subscription_id,
             s.marketplace_fee_requested, s.marketplace_fee_confirmed,
             s.marketplace_fee_reversed, s.marketplace_fee_status
      FROM registrations_base r
      JOIN payment_provider_snapshots s ON s.registration_id = r.id
      JOIN subscriptions sub ON sub.organization_id = r.organization_id
      WHERE r.id = $1
    `, [fixtures.pendingRegistration.id]);
    if (preserved.rows.length !== 1) throw new Error('Historical payment or subscription rows were not preserved.');
    const row = preserved.rows[0];
    if (row.provider_preference_id !== 'legacy-preference-0128'
      || row.provider_payment_id !== 'legacy-payment-0128'
      || row.snapshot_amount !== '1500.00'
      || row.snapshot_processor_fee !== '75.00'
      || row.ledger_rows !== 2
      || row.refunds !== 1
      || row.provider_subscription_id !== null
      || row.marketplace_fee_requested !== null
      || row.marketplace_fee_confirmed !== null
      || row.marketplace_fee_reversed !== null
      || row.marketplace_fee_status !== null) {
      throw new Error('Migration 0128 changed synthetic historical financial values or backfilled unknown reconciliation values.');
    }

    const migration = await testDb.query(
      "SELECT count(*)::int AS count FROM schema_migrations WHERE version = '0128_mercadopago_financial_hardening'"
    );
    const attempts = await testDb.query('SELECT count(*)::int AS count FROM ticket_checkout_preference_attempts');
    const policies = await testDb.query(`
      SELECT count(*)::int AS count FROM pg_policies
      WHERE schemaname = 'public' AND tablename IN
        ('ticket_checkout_preference_attempts', 'payment_dispute_cases', 'payment_dispute_case_snapshots', 'payment_provider_refunds')
    `);
    if (migration.rows[0].count !== 1 || attempts.rows[0].count !== 0 || policies.rows[0].count !== 4) {
      throw new Error('Migration 0128 is missing its tracking row, empty preference-attempt table, or tenant policies.');
    }
    console.log('Migration 0128 history PASS: synthetic payment, refund, snapshot, preference, and subscription values preserved; reconciliation fields remain NULL.');
  } finally {
    try {
      if (fixtures) await helpers.resetDatabase();
    } finally {
      await testDb.pool.end();
      await removeTestStorageDirectory(storageRoot);
    }
  }
};

main().catch((error) => {
  console.error(`Migration 0128 history test failed: ${error.message}`);
  process.exitCode = 1;
});
