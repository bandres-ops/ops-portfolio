const fs = require('node:fs/promises');
const path = require('node:path');
const { Client } = require('pg');

const databaseUrl = process.env.TEST_DATABASE_URL;
const { MIGRATION_FIXTURE_DATABASE_NAMES, validateTestDatabaseTarget } = require('./testDatabaseSafety');
const migrationDir = path.join(__dirname, '..', 'db', 'migrations');
const historicalRegistrationId = '31000000-0000-0000-0000-000000000001';
const organizationId = '11000000-0000-0000-0000-000000000001';
const userId = '12000000-0000-0000-0000-000000000001';

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const readMigration = (version) => fs.readFile(
  path.join(migrationDir, version, 'up.sql'),
  'utf8',
);

const baselineSchema = `
  CREATE EXTENSION IF NOT EXISTS pgcrypto;
  CREATE TABLE organizations (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL);
  CREATE TABLE attendees (id UUID PRIMARY KEY DEFAULT gen_random_uuid());
  CREATE TABLE users (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), email TEXT UNIQUE);
  CREATE TABLE registrations_base (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), event_id UUID NOT NULL,
    full_name VARCHAR(255) NOT NULL, email VARCHAR(255) NOT NULL, phone VARCHAR(80),
    ticket_type TEXT, ticket_price NUMERIC, payment_status VARCHAR(50) NOT NULL DEFAULT 'pending',
    payment_id TEXT, qr_code VARCHAR(255), qr_image_url TEXT,
    checked_in BOOLEAN NOT NULL DEFAULT FALSE, checked_in_at TIMESTAMPTZ,
    additional_data JSONB NOT NULL DEFAULT '{}'::jsonb, notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    paid_at TIMESTAMPTZ, deleted_at TIMESTAMPTZ,
    organization_id UUID NOT NULL REFERENCES organizations(id),
    approved_by UUID, approved_at TIMESTAMPTZ, identifikte_fee_percent NUMERIC,
    currency TEXT, base_amount NUMERIC, identifikte_fee_amount NUMERIC, buyer_total NUMERIC,
    payment_provider TEXT, provider_payment_id TEXT, provider_preference_id TEXT,
    payment_approved_at TIMESTAMPTZ, money_release_date TIMESTAMPTZ,
    settlement_status TEXT, processor_fee NUMERIC, registration_source TEXT,
    payment_method TEXT, manual_reason TEXT, manual_created_by UUID, manual_created_at TIMESTAMPTZ
  );
  CREATE VIEW registrations AS SELECT * FROM registrations_base WHERE deleted_at IS NULL;
`;

const run = async () => {
  if (!databaseUrl) throw new Error('TEST_DATABASE_URL required for the Phase 3 migration test');
  validateTestDatabaseTarget(process.env, { allowedDatabaseNames: MIGRATION_FIXTURE_DATABASE_NAMES });
  const parsed = new URL(databaseUrl);
  assert(['localhost', '127.0.0.1', '::1'].includes(parsed.hostname), 'Refusing a non-local database host');
  assert(parsed.port === '5434'
    && parsed.pathname === '/identifikte_ephemeral_phase3_migration_test'
    && parsed.username === 'testuser', 'Refusing a database outside the dedicated isolated phase3 test target');

  const client = new Client({ connectionString: databaseUrl, connectionTimeoutMillis: 3000 });
  await client.connect();
  try {
    const identity = await client.query(`
      SELECT current_database() AS database, current_user AS username,
             inet_server_port() AS port, to_regclass('public.schema_migrations') IS NOT NULL AS has_migrations,
             (SELECT COUNT(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')) AS public_objects
    `);
    assert(identity.rows[0].database === parsed.pathname.slice(1), 'Unexpected database name');
    assert(identity.rows[0].username === 'testuser' && identity.rows[0].port === 5432, 'Unexpected database user or server port');
    assert(identity.rows[0].has_migrations === false && identity.rows[0].public_objects === 0, 'Refusing a database that already contains objects or migration state');

    await client.query(baselineSchema);
    await client.query(`INSERT INTO organizations (id, name) VALUES ($1, 'Phase 3 isolated test organization')`, [organizationId]);
    await client.query(`INSERT INTO users (id, email) VALUES ($1, 'phase3-migration-test@example.test')`, [userId]);
    await client.query(
      `INSERT INTO registrations_base (id, event_id, full_name, email, payment_status, qr_code, organization_id)
       VALUES ($1, $2, 'Historical Sample', 'historical@example.test', 'paid', 'legacy-registration-qr', $3)`,
      [historicalRegistrationId, '21000000-0000-0000-0000-000000000001', organizationId],
    );
    const before = await client.query('SELECT COUNT(*)::int AS count FROM registrations_base');

    for (const version of ['0116_participant_identity_organization_profiles', '0117_participant_credentials']) {
      await client.query('BEGIN');
      try {
        await client.query(await readMigration(version));
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }

    const historical = await client.query(
      `SELECT COUNT(*)::int AS count, qr_code, participant_profile_id
       FROM registrations_base WHERE id = $1 GROUP BY qr_code, participant_profile_id`,
      [historicalRegistrationId],
    );
    assert(historical.rows.length === 1, 'Historical registration disappeared');
    assert(historical.rows[0].count === before.rows[0].count, 'Historical registration count changed');
    assert(historical.rows[0].qr_code === 'legacy-registration-qr', 'Historical QR changed');
    assert(historical.rows[0].participant_profile_id === null, 'Historical registration was backfilled');

    const profile = await client.query(
      `WITH identity AS (
         INSERT INTO participant_identities (created_in_organization_id) VALUES ($1) RETURNING id
       ) INSERT INTO organization_participant_profiles (organization_id, participant_identity_id, full_name)
         SELECT $1, id, 'New Participant' FROM identity RETURNING id`,
      [organizationId],
    );
    const profileId = profile.rows[0].id;
    await client.query(
      `INSERT INTO participant_credentials (organization_id, participant_profile_id, credential_type, token_hash, issued_by)
       VALUES ($1, $2, 'physical', $3, $4)`,
      [organizationId, profileId, 'a'.repeat(64), userId],
    );
    let uniquenessEnforced = false;
    await client.query('BEGIN');
    try {
      await client.query('SAVEPOINT second_active_credential');
      await client.query(
        `INSERT INTO participant_credentials (organization_id, participant_profile_id, credential_type, token_hash, issued_by)
         VALUES ($1, $2, 'physical', $3, $4)`,
        [organizationId, profileId, 'b'.repeat(64), userId],
      );
    } catch (error) {
      uniquenessEnforced = error.code === '23505';
      await client.query('ROLLBACK TO SAVEPOINT second_active_credential');
    }
    await client.query('RELEASE SAVEPOINT second_active_credential');
    await client.query('ROLLBACK');
    assert(uniquenessEnforced, 'Database did not enforce one active physical credential per profile');

    const constraints = await client.query(`
      SELECT c.conname FROM pg_constraint c
      WHERE c.conrelid = 'participant_credentials'::regclass
        AND c.conname = 'participant_credentials_profile_org_fk'
    `);
    assert(constraints.rows.length === 1, 'Organization-scoped profile FK is missing');
    console.log(JSON.stringify({
      database: identity.rows[0].database,
      migrations: ['0116_participant_identity_organization_profiles', '0117_participant_credentials'],
      historicalRegistrationCountBeforeAndAfter: [before.rows[0].count, historical.rows[0].count],
      historicalQrPreserved: true,
      historicalProfileStillNull: true,
      activePhysicalUniquenessEnforced: uniquenessEnforced,
      organizationScopedForeignKey: true,
    }, null, 2));
  } finally {
    await client.end();
  }
};

run().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
