import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app, server } from '../../src/index';
import db from '../../src/config/database';
import { signTokenPair } from '../../src/services/refreshSessionStore';
import { runWithTenantContext } from '../../src/middleware/tenantContext';
import { resolveEventAccess } from '../../src/middleware/auth';
import crypto from 'crypto';

describe('Audit: Tenant Isolation (RLS)', () => {
  let superadminToken;
  let orgA;
  let orgB;
  let ownerA;
  let ownerB;
  let eventA;

  beforeAll(async () => {
    // We assume the DB is clean or we can create fresh orgs
    const superadmin = {
      id: crypto.randomUUID(),
      email: 'audit-superadmin@identifikte.com',
      role: 'superadmin',
      status: 'active',
    };
    const session = { sessionId: crypto.randomUUID(), familyId: crypto.randomUUID() };
    const tokens = signTokenPair(superadmin, session);
    superadminToken = tokens.accessToken;
  });

  afterAll(async () => {
    await db.pool.end();
  });

  it('1. Create Org A and Owner A', async () => {
    const resOrg = await request(app)
      .post('/api/superadmin/organizations')
      .set('Authorization', `Bearer ${superadminToken}`)
      .send({ name: 'Org A (Audit)' });
    
    expect(resOrg.status).toBe(201);
    orgA = resOrg.body.data.organization;

    const resOwner = await request(app)
      .post(`/api/superadmin/organizations/${orgA.id}/owner`)
      .set('Authorization', `Bearer ${superadminToken}`)
      .send({
        fullName: 'Owner Org A',
        email: `owner.a.${Date.now()}@identifikte.com`,
        password: 'Password123!',
      });
    
    expect(resOwner.status).toBe(201);
    ownerA = resOwner.body.data.owner;
  });

  it('2. Create Org B and Owner B', async () => {
    const resOrg = await request(app)
      .post('/api/superadmin/organizations')
      .set('Authorization', `Bearer ${superadminToken}`)
      .send({ name: 'Org B (Audit)' });
    
    expect(resOrg.status).toBe(201);
    orgB = resOrg.body.data.organization;

    const resOwner = await request(app)
      .post(`/api/superadmin/organizations/${orgB.id}/owner`)
      .set('Authorization', `Bearer ${superadminToken}`)
      .send({
        fullName: 'Owner Org B',
        email: `owner.b.${Date.now()}@identifikte.com`,
        password: 'Password123!',
      });
    
    expect(resOwner.status).toBe(201);
    ownerB = resOwner.body.data.owner;
  });

  it('3. Owner A creates an Event', async () => {
    const sessionA = { sessionId: crypto.randomUUID(), familyId: crypto.randomUUID() };
    const tokensA = signTokenPair({ ...ownerA, organization_id: orgA.id }, sessionA);
    const tokenA = tokensA.accessToken;

    const resEvent = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${tokenA}`)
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

  it('4. Owner B cannot see Org A events via tenant-scoped DB access or API', async () => {
    const sessionB = { sessionId: crypto.randomUUID(), familyId: crypto.randomUUID() };
    const tokensB = signTokenPair({ ...ownerB, organization_id: orgB.id }, sessionB);
    const tokenB = tokensB.accessToken;

    const eventsVisibleToB = await runWithTenantContext({ organizationId: orgB.id }, async () => {
      const result = await db.query(`SELECT * FROM events_base WHERE id = $1`, [eventA.id]);
      return result.rows;
    });

    expect(eventsVisibleToB).toHaveLength(0);

    const apiResult = await request(app)
      .get(`/api/events/${eventA.id}/registrations`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(apiResult.status).toBe(403);
  });

  it('5. Org B cannot edit a valid event ID belonging to Org A', async () => {
    const sessionB = { sessionId: crypto.randomUUID(), familyId: crypto.randomUUID() };
    const tokenB = signTokenPair({ ...ownerB, organization_id: orgB.id }, sessionB).accessToken;

    const result = await runWithTenantContext({ organizationId: orgB.id }, () => db.query(
      `UPDATE events_base SET name = name WHERE id = $1 RETURNING id`,
      [eventA.id]
    ));
    expect(result.rowCount).toBe(0);

    const apiResult = await request(app)
      .patch(`/api/superadmin/events/${eventA.id}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ name: 'must-not-change' });
    expect([403, 404]).toContain(apiResult.status);
  });

  it('6. A valid event ID from another organization is forbidden/not found for staff access', async () => {
    const access = await runWithTenantContext({ organizationId: orgB.id }, () => resolveEventAccess({
      id: crypto.randomUUID(),
      role: 'staff',
      organizationId: orgB.id,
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
