const fs = require('node:fs/promises');
const path = require('node:path');
const { Client } = require('pg');

const databaseUrl = process.env.TEST_DATABASE_URL;
const { MIGRATION_FIXTURE_DATABASE_NAMES, validateTestDatabaseTarget } = require('./testDatabaseSafety');
const migrationPath = path.join(__dirname, '..', 'db', 'migrations', '0116_participant_identity_organization_profiles', 'up.sql');
const orgA = '10000000-0000-0000-0000-000000000001';
const orgB = '10000000-0000-0000-0000-000000000002';
const profileA = '20000000-0000-0000-0000-000000000001';
const batchIdentityId = '40000000-0000-0000-0000-000000000002';
const batchProfileId = '20000000-0000-0000-0000-000000000002';

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const run = async () => {
  if (!databaseUrl) throw new Error('TEST_DATABASE_URL required for the Phase 2 migration test');
  validateTestDatabaseTarget(process.env, { allowedDatabaseNames: MIGRATION_FIXTURE_DATABASE_NAMES });
  const parsed = new URL(databaseUrl);

  const client = new Client({ connectionString: databaseUrl, connectionTimeoutMillis: 3000 });
  await client.connect();
  try {
    const identity = await client.query(`
      SELECT current_database() AS database, inet_server_addr()::text AS server,
             inet_server_port() AS port,
             (SELECT COUNT(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
              WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','S','f'))::int AS public_objects
    `);
    assert(identity.rows[0].database === parsed.pathname.slice(1), 'Unexpected database name');
    assert(identity.rows[0].port === 5432, 'Unexpected PostgreSQL server port');
    assert(identity.rows[0].public_objects === 0, 'Refusing a database that already contains application objects');

    await client.query(`
      CREATE TABLE organizations (id UUID PRIMARY KEY, name TEXT NOT NULL);
      CREATE TABLE attendees (id UUID PRIMARY KEY, email TEXT NOT NULL UNIQUE);
      CREATE TABLE registrations_base (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(), event_id UUID NOT NULL,
        full_name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT, ticket_type TEXT,
        ticket_price NUMERIC, payment_status TEXT, payment_id TEXT, qr_code TEXT,
        qr_image_url TEXT, checked_in BOOLEAN, checked_in_at TIMESTAMPTZ,
        additional_data JSONB, notes TEXT, created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(), paid_at TIMESTAMPTZ, deleted_at TIMESTAMPTZ,
        organization_id UUID NOT NULL DEFAULT NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid,
        approved_by UUID, approved_at TIMESTAMPTZ,
        identifikte_fee_percent NUMERIC, currency TEXT, base_amount NUMERIC,
        identifikte_fee_amount NUMERIC, buyer_total NUMERIC, payment_provider TEXT,
        provider_payment_id TEXT, provider_preference_id TEXT, payment_approved_at TIMESTAMPTZ,
        money_release_date TIMESTAMPTZ, settlement_status TEXT, processor_fee NUMERIC,
        registration_source TEXT, payment_method TEXT, manual_reason TEXT,
        manual_created_by UUID, manual_created_at TIMESTAMPTZ
      );
      CREATE UNIQUE INDEX registrations_test_active_event_email_idx
        ON registrations_base (event_id, email) WHERE deleted_at IS NULL;
      CREATE VIEW registrations AS SELECT
        id, event_id, full_name, email, phone, ticket_type, ticket_price,
        payment_status, payment_id, qr_code, qr_image_url, checked_in, checked_in_at,
        additional_data, notes, created_at, updated_at, paid_at, deleted_at,
        organization_id, approved_by, approved_at, identifikte_fee_percent, currency,
        base_amount, identifikte_fee_amount, buyer_total, payment_provider,
        provider_payment_id, provider_preference_id, payment_approved_at,
        money_release_date, settlement_status, processor_fee, registration_source,
        payment_method, manual_reason, manual_created_by, manual_created_at
      FROM registrations_base WHERE deleted_at IS NULL;
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'phase2_app') THEN
          CREATE ROLE phase2_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
        END IF;
      END $$;
      INSERT INTO organizations (id, name) VALUES ('${orgA}', 'Org A'), ('${orgB}', 'Org B');
      INSERT INTO registrations_base (event_id, full_name, email, payment_status, qr_code, organization_id)
      VALUES ('30000000-0000-0000-0000-000000000001', 'Historical Person', 'old@example.com', 'paid', 'legacy-qr', '${orgA}');
    `);

    const before = await client.query('SELECT COUNT(*)::int AS count FROM registrations_base');
    await client.query('BEGIN');
    try {
      await client.query(await fs.readFile(migrationPath, 'utf8'));
      await client.query('GRANT SELECT, INSERT, UPDATE ON participant_identities, organization_participant_profiles, registrations_base, registrations TO phase2_app');
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }

    const historical = await client.query('SELECT COUNT(*)::int AS count, MIN(qr_code) AS qr_code, MIN(participant_profile_id::text) AS profile FROM registrations_base');
    assert(historical.rows[0].count === before.rows[0].count, 'Migration changed the historical registration count');
    assert(historical.rows[0].qr_code === 'legacy-qr' && historical.rows[0].profile === null, 'Migration changed historical QR or performed an unsafe backfill');

    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE phase2_app');
    await client.query("SELECT set_config('app.current_org_id', $1, true), set_config('app.is_superadmin', '0', true)", [orgA]);
    await client.query('INSERT INTO participant_identities (id, created_in_organization_id) VALUES ($1, $2)', ['40000000-0000-0000-0000-000000000001', orgA]);
    await client.query(`INSERT INTO organization_participant_profiles (id, organization_id, participant_identity_id, full_name)
      VALUES ($1, $2, $3, 'Participant A')`, [profileA, orgA, '40000000-0000-0000-0000-000000000001']);
    const batchResult = await client.query(
      `WITH people AS MATERIALIZED (
         SELECT * FROM unnest($1::uuid[], $2::uuid[], $3::text[], $4::text[], $5::text[])
           AS p(identity_id, profile_id, full_name, email, phone)
       ), created_identities AS (
         INSERT INTO participant_identities (id, created_in_organization_id)
         SELECT identity_id, $6 FROM people RETURNING id
       ), created_profiles AS (
         INSERT INTO organization_participant_profiles (
           id, organization_id, participant_identity_id, full_name, email, phone
         )
         SELECT p.profile_id, $6, i.id, p.full_name, p.email, p.phone
         FROM people p JOIN created_identities i ON i.id = p.identity_id
         RETURNING id
       ) SELECT COUNT(*)::int AS created FROM created_profiles`,
      [[batchIdentityId], [batchProfileId], ['Imported Person'], ['imported@example.com'], [null], orgA]
    );
    assert(batchResult.rows[0].created === 1, 'Bulk identity/profile creation failed');
    const importedRegistration = await client.query(
      `INSERT INTO registrations (
         event_id, full_name, email, phone, ticket_type, ticket_price,
         payment_status, participant_profile_id, updated_at
       )
       SELECT $1, source.full_name, source.email, source.phone, source.ticket_type,
              source.ticket_price, source.payment_status, source.participant_profile_id, NOW()
       FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::numeric[], $7::text[], $8::uuid[])
         AS source(full_name, email, phone, ticket_type, ticket_price, payment_status, participant_profile_id)
       ON CONFLICT (event_id, email) WHERE deleted_at IS NULL
       DO UPDATE SET
         full_name = EXCLUDED.full_name,
         phone = COALESCE(EXCLUDED.phone, registrations.phone),
         ticket_type = COALESCE(EXCLUDED.ticket_type, registrations.ticket_type),
         ticket_price = COALESCE(EXCLUDED.ticket_price, registrations.ticket_price),
         payment_status = EXCLUDED.payment_status,
         participant_profile_id = COALESCE(registrations.participant_profile_id, EXCLUDED.participant_profile_id),
         updated_at = NOW()
       RETURNING participant_profile_id`,
      ['30000000-0000-0000-0000-000000000004', ['Imported Person'], ['imported@example.com'], [null], ['General'], [10], ['paid'], [batchProfileId]]
    );
    assert(importedRegistration.rows[0]?.participant_profile_id === batchProfileId, 'Registration import did not attach the organization profile');
    await client.query('COMMIT');

    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE phase2_app');
    await client.query("SELECT set_config('app.current_org_id', $1, true), set_config('app.is_superadmin', '0', true)", [orgB]);
    const crossTenantProfile = await client.query('SELECT id FROM organization_participant_profiles WHERE id = $1', [profileA]);
    const crossTenantIdentity = await client.query('SELECT id FROM participant_identities WHERE id = $1', ['40000000-0000-0000-0000-000000000001']);
    assert(crossTenantProfile.rowCount === 0 && crossTenantIdentity.rowCount === 0, 'Tenant B can read Org A participant data');
    await client.query('ROLLBACK');

    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE phase2_app');
    await client.query("SELECT set_config('app.current_org_id', $1, true), set_config('app.is_superadmin', '0', true)", [orgB]);
    await client.query('SAVEPOINT cross_tenant_fk');
    let rejected = false;
    try {
      await client.query(`INSERT INTO registrations_base (event_id, full_name, email, payment_status, organization_id, participant_profile_id)
        VALUES ('30000000-0000-0000-0000-000000000002', 'Invalid link', 'invalid@example.com', 'pending', $1, $2)`, [orgB, profileA]);
    } catch (error) {
      rejected = error.code === '23503';
      await client.query('ROLLBACK TO SAVEPOINT cross_tenant_fk');
    }
    assert(rejected, 'Composite organization/profile FK accepted a cross-tenant registration link');
    await client.query('ROLLBACK');
    process.stdout.write('Participant identity migration validation passed: isolated DB, historical rows/QR preserved, no backfill, RLS isolation and cross-tenant FK enforced.\n');
  } finally {
    await client.end();
  }
};

run().catch((error) => {
  process.stderr.write(`Participant migration validation failed: ${error.message}\n`);
  process.exitCode = 1;
});
