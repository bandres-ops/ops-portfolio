import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app, server } from '../../src/index.js';
import db from '../../src/config/database.js';
import { resolveEventAccess } from '../../src/middleware/auth.js';
import crypto from 'crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Client } = require('pg');
const helpers = require('./helpers.js');
const testDb = require('./testDatabase.js');
const { prepareDatabase, resetDatabase, seedBaseFixtures } = helpers;
const OWNER_PASSWORD = 'Password123!';

describe('Audit: Tenant Isolation (RLS)', () => {
  let superadminToken;
  let orgA;
  let orgB;
  let ownerA;
  let ownerB;
  let eventA;
  let ownerTokenA;
  let ownerTokenB;

  beforeAll(async () => {
    prepareDatabase();
    await resetDatabase();
    const fixtures = await seedBaseFixtures();
    const login = await request(app).post('/api/auth/login').send({
      email: fixtures.superadmin.email,
      password: fixtures.password,
    });
    superadminToken = login.body.data.accessToken;
  });

  afterAll(async () => {
    await resetDatabase();
  });

  it('1. Create Org A and Owner A', async () => {
    const plan = await testDb.pool.query(`SELECT id FROM plans WHERE plan_code = 'standard' LIMIT 1`);
    const ownerEmail = `owner.a.${Date.now()}@identifikte.test`;
    const resOrg = await request(app)
      .post('/api/superadmin/organizations')
      .set('Authorization', `Bearer ${superadminToken}`)
      .send({
        name: 'Org A (Audit)',
        planId: plan.rows[0].id,
        ownerFullName: 'Owner Org A',
        ownerEmail,
        ownerPassword: OWNER_PASSWORD,
      });
    
    expect(resOrg.status).toBe(201);
    orgA = resOrg.body.data.organization;

    const verifiedOwnerA = await testDb.pool.query(
      `UPDATE users SET email_verified_at = NOW() WHERE organization_id = $1 AND email = $2 RETURNING *`,
      [orgA.id, ownerEmail]
    );
    ownerA = verifiedOwnerA.rows[0];
    const ownerLogin = await request(app).post('/api/auth/login').send({ email: ownerA.email, password: OWNER_PASSWORD });
    ownerTokenA = ownerLogin.body.data.accessToken;
  });

  it('2. Create Org B and Owner B', async () => {
    const plan = await testDb.pool.query(`SELECT id FROM plans WHERE plan_code = 'standard' LIMIT 1`);
    const ownerEmail = `owner.b.${Date.now()}@identifikte.test`;
    const resOrg = await request(app)
      .post('/api/superadmin/organizations')
      .set('Authorization', `Bearer ${superadminToken}`)
      .send({
        name: 'Org B (Audit)',
        planId: plan.rows[0].id,
        ownerFullName: 'Owner Org B',
        ownerEmail,
        ownerPassword: OWNER_PASSWORD,
      });
    
    expect(resOrg.status).toBe(201);
    orgB = resOrg.body.data.organization;

    const verifiedOwnerB = await testDb.pool.query(
      `UPDATE users SET email_verified_at = NOW() WHERE organization_id = $1 AND email = $2 RETURNING *`,
      [orgB.id, ownerEmail]
    );
    ownerB = verifiedOwnerB.rows[0];
    const ownerLogin = await request(app).post('/api/auth/login').send({ email: ownerB.email, password: OWNER_PASSWORD });
    ownerTokenB = ownerLogin.body.data.accessToken;
  });

  it('3. Owner A creates an Event', async () => {
    const resEvent = await request(app)
      .post('/api/superadmin/events')
      .set('Authorization', `Bearer ${ownerTokenA}`)
      .send({
        name: 'Event of Org A',
        dates: {
          startDate: new Date().toISOString(),
          endDate: new Date(Date.now() + 86400000).toISOString(),
        },
      });

    expect(resEvent.status).toBe(201);
    eventA = resEvent.body.data?.event || resEvent.body.event;
    expect(eventA?.id).toBeTruthy();
  });

  it('4. Owner B cannot see Org A events via the tenant-scoped API', async () => {
    const apiResult = await request(app)
      .get(`/api/events/${eventA.id}/registrations`)
      .set('Authorization', `Bearer ${ownerTokenB}`);
    expect(apiResult.status).toBe(403);
  });

  it('5. Org B cannot edit a valid event ID belonging to Org A', async () => {
    const apiResult = await request(app)
      .patch(`/api/superadmin/events/${eventA.id}`)
      .set('Authorization', `Bearer ${ownerTokenB}`)
      .send({ name: 'must-not-change' });
    expect([403, 404]).toContain(apiResult.status);
  });

  it('6. A valid event ID from another organization is forbidden/not found for staff access', async () => {
    const access = await db.withTenantTransaction(orgB.id, () => resolveEventAccess({
      id: crypto.randomUUID(), role: 'staff', organizationId: orgB.id,
    }, eventA.id));
    expect(access.allowed).toBe(false);
    expect(access.reason).toBe('EVENT_FORBIDDEN');
  });

  it('7. Superadmin crosses tenants only through the explicit global path', async () => {
    const result = await db.withGlobalTransaction({
      actor: { role: 'superadmin' },
      reason: 'tenant isolation integration test',
    }, (client) => client.query(`SELECT id FROM events_base WHERE id = $1`, [eventA.id]));

    expect(result.rows).toHaveLength(1);
  });
});

describe('PostgreSQL RLS with a restricted login role', () => {
  const roleName = `ik_rls_probe_${crypto.randomUUID().replaceAll('-', '')}`;
  const rolePassword = crypto.randomBytes(32).toString('hex');
  let restrictedClient;
  let restrictedFixtures;
  let orgA;
  let orgB;
  let eventA;
  let eventB;
  let identityA;
  let identityB;
  let profileA;
  let profileB;
  let credentialA;
  let credentialB;
  let roleCreated = false;

  beforeAll(async () => {
    helpers.prepareDatabase();
    await helpers.resetDatabase();
    restrictedFixtures = await helpers.seedBaseFixtures();

    const plan = await testDb.pool.query("SELECT id FROM plans WHERE plan_code = 'standard' LIMIT 1");
    const organizations = await Promise.all(['RLS Probe A', 'RLS Probe B'].map(async (name) => {
      const result = await testDb.pool.query(
        'INSERT INTO organizations (name, active_plan_id) VALUES ($1, $2) RETURNING id',
        [name, plan.rows[0].id]
      );
      return result.rows[0].id;
    }));
    [orgA, orgB] = organizations;

    eventA = await helpers.createEvent({
      superadminId: restrictedFixtures.superadmin.id,
      adminId: restrictedFixtures.admin.id,
      organizationId: orgA,
      name: 'RLS Private Event A',
      slug: `rls-private-a-${crypto.randomUUID()}`,
      price: 100,
      status: 'draft',
    });
    eventB = await helpers.createEvent({
      superadminId: restrictedFixtures.superadmin.id,
      adminId: restrictedFixtures.admin.id,
      organizationId: orgB,
      name: 'RLS Private Event B',
      slug: `rls-private-b-${crypto.randomUUID()}`,
      price: 100,
      status: 'draft',
    });

    identityA = (await testDb.pool.query(
      'INSERT INTO participant_identities (created_in_organization_id) VALUES ($1) RETURNING id', [orgA],
    )).rows[0].id;
    identityB = (await testDb.pool.query(
      'INSERT INTO participant_identities (created_in_organization_id) VALUES ($1) RETURNING id', [orgB],
    )).rows[0].id;
    profileA = (await testDb.pool.query(
      `INSERT INTO organization_participant_profiles (organization_id, participant_identity_id, full_name)
       VALUES ($1, $2, 'Private participant A') RETURNING id`, [orgA, identityA],
    )).rows[0].id;
    profileB = (await testDb.pool.query(
      `INSERT INTO organization_participant_profiles (organization_id, participant_identity_id, full_name)
       VALUES ($1, $2, 'Private participant B') RETURNING id`, [orgB, identityB],
    )).rows[0].id;
    credentialA = (await testDb.pool.query(
      `INSERT INTO participant_credentials (organization_id, participant_profile_id, issued_by, token_hash)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [orgA, profileA, restrictedFixtures.superadmin.id, crypto.randomBytes(32).toString('hex')],
    )).rows[0].id;
    credentialB = (await testDb.pool.query(
      `INSERT INTO participant_credentials (organization_id, participant_profile_id, issued_by, token_hash)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [orgB, profileB, restrictedFixtures.superadmin.id, crypto.randomBytes(32).toString('hex')],
    )).rows[0].id;

    helpers.assertTestDatabaseTarget();
    const target = new URL(process.env.TEST_DATABASE_URL);
    const targetDatabase = target.pathname.slice(1);
    if (target.hostname !== '127.0.0.1' || process.env.NODE_ENV !== 'test'
      || targetDatabase !== 'identifikte_ephemeral_phase4_validation_test') {
      throw new Error('Refusing to create the restricted RLS role outside local integration PostgreSQL');
    }

    await testDb.pool.query(`CREATE ROLE ${roleName} LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '${rolePassword}'`);
    roleCreated = true;
    await testDb.pool.query(`GRANT CONNECT ON DATABASE ${targetDatabase} TO ${roleName}`);
    await testDb.pool.query(`GRANT USAGE ON SCHEMA public TO ${roleName}`);
    await testDb.pool.query(`GRANT SELECT, UPDATE ON TABLE public.events_base TO ${roleName}`);
    // Migration 0119 adds a published-page EXISTS subquery to the events_base
    // SELECT policy. The restricted role needs this narrow privilege for that
    // policy expression; public_event_pages RLS still limits visible rows.
    await testDb.pool.query(`GRANT SELECT ON TABLE public.public_event_pages TO ${roleName}`);
    await testDb.pool.query(`GRANT SELECT ON TABLE public.participant_identities, public.organization_participant_profiles, public.participant_credentials TO ${roleName}`);

    restrictedClient = new Client({
      host: target.hostname,
      port: Number(target.port),
      database: targetDatabase,
      user: roleName,
      password: rolePassword,
    });
    await restrictedClient.connect();
  }, 30000);

  afterAll(async () => {
    if (restrictedClient) await restrictedClient.end();
    if (roleCreated) {
      helpers.assertTestDatabaseTarget();
      await testDb.pool.query(`DROP OWNED BY ${roleName}`);
      await testDb.pool.query(`DROP ROLE ${roleName}`);
    }
    await helpers.resetDatabase();
    await db.pool.end();
  }, 30000);

  it('enforces the current event tenant policy with current_user and session_user restricted', async () => {
    const identity = await restrictedClient.query(
      `SELECT current_user, session_user, rolsuper, rolbypassrls
       FROM pg_roles WHERE rolname = current_user`
    );
    expect(identity.rows[0]).toMatchObject({
      current_user: roleName,
      session_user: roleName,
      rolsuper: false,
      rolbypassrls: false,
    });

    const queryTenant = async (organizationId, sql, values = []) => {
      await restrictedClient.query('BEGIN');
      try {
        await restrictedClient.query("SELECT set_config('app.current_org_id', $1, true)", [organizationId]);
        await restrictedClient.query("SELECT set_config('app.is_superadmin', '0', true)");
        const result = await restrictedClient.query(sql, values);
        await restrictedClient.query('COMMIT');
        return result;
      } catch (error) {
        await restrictedClient.query('ROLLBACK');
        throw error;
      }
    };

    const visibleA = await queryTenant(orgA,
      'SELECT id, organization_id FROM events_base WHERE id = ANY($1::uuid[]) ORDER BY id',
      [[eventA.id, eventB.id]]);
    expect(visibleA.rows).toEqual([{ id: eventA.id, organization_id: orgA }]);

    const deniedUpdateB = await queryTenant(orgA,
      'UPDATE events_base SET name = $1 WHERE id = $2 RETURNING id',
      ['Cross-tenant update must not apply', eventB.id]);
    expect(deniedUpdateB.rowCount).toBe(0);
    const allowedUpdateA = await queryTenant(orgA,
      'UPDATE events_base SET name = $1 WHERE id = $2 RETURNING id',
      ['Tenant A update applied', eventA.id]);
    expect(allowedUpdateA.rowCount).toBe(1);

    const visibleB = await queryTenant(orgB,
      'SELECT id, organization_id FROM events_base WHERE id = ANY($1::uuid[]) ORDER BY id',
      [[eventA.id, eventB.id]]);
    expect(visibleB.rows).toEqual([{ id: eventB.id, organization_id: orgB }]);

    const visibleParticipantsA = await queryTenant(orgA,
      `SELECT p.id AS profile_id, p.full_name, c.id AS credential_id
       FROM organization_participant_profiles p
       JOIN participant_credentials c ON c.participant_profile_id = p.id
       WHERE p.id = ANY($1::uuid[]) ORDER BY p.id`,
      [[profileA, profileB]]);
    expect(visibleParticipantsA.rows).toEqual([{
      profile_id: profileA,
      full_name: 'Private participant A',
      credential_id: credentialA,
    }]);
    const visibleIdentitiesA = await queryTenant(orgA,
      'SELECT id FROM participant_identities WHERE id = ANY($1::uuid[]) ORDER BY id',
      [[identityA, identityB]]);
    expect(visibleIdentitiesA.rows.map((row) => row.id)).toEqual([identityA]);

    const visibleParticipantsB = await queryTenant(orgB,
      `SELECT p.id AS profile_id, p.full_name, c.id AS credential_id
       FROM organization_participant_profiles p
       JOIN participant_credentials c ON c.participant_profile_id = p.id
       WHERE p.id = ANY($1::uuid[]) ORDER BY p.id`,
      [[profileA, profileB]]);
    expect(visibleParticipantsB.rows).toEqual([{
      profile_id: profileB,
      full_name: 'Private participant B',
      credential_id: credentialB,
    }]);

    await restrictedClient.query('BEGIN');
    try {
      await restrictedClient.query("SELECT set_config('app.is_superadmin', '0', true)");
      const withoutTenant = await restrictedClient.query(
        'SELECT id FROM events_base WHERE id = ANY($1::uuid[]) ORDER BY id',
        [[eventA.id, eventB.id]]
      );
      expect(withoutTenant.rows).toEqual([]);
      await restrictedClient.query('COMMIT');
    } catch (error) {
      await restrictedClient.query('ROLLBACK');
      throw error;
    }

    const persisted = await testDb.pool.query(
      'SELECT id, organization_id, name FROM events_base WHERE id = ANY($1::uuid[]) ORDER BY id',
      [[eventA.id, eventB.id]]
    );
    expect(persisted.rows).toContainEqual({ id: eventA.id, organization_id: orgA, name: 'Tenant A update applied' });
    expect(persisted.rows).toContainEqual({ id: eventB.id, organization_id: orgB, name: 'RLS Private Event B' });
  });
});
