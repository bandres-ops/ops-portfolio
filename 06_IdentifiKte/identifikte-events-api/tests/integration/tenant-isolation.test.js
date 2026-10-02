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

    const target = new URL(process.env.DATABASE_URL);
    helpers.assertTestDatabaseTarget();
    if (target.hostname !== '127.0.0.1' || target.port !== '5433'
      || target.pathname !== '/identifikte_test' || process.env.NODE_ENV !== 'test') {
      throw new Error('Refusing to create the restricted RLS role outside local integration PostgreSQL');
    }

    await testDb.pool.query(`CREATE ROLE ${roleName} LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD '${rolePassword}'`);
    roleCreated = true;
    await testDb.pool.query(`GRANT CONNECT ON DATABASE identifikte_test TO ${roleName}`);
    await testDb.pool.query(`GRANT USAGE ON SCHEMA public TO ${roleName}`);
    await testDb.pool.query(`GRANT SELECT, UPDATE ON TABLE public.events_base TO ${roleName}`);

    restrictedClient = new Client({
      host: target.hostname,
      port: Number(target.port),
      database: target.pathname.slice(1),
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
