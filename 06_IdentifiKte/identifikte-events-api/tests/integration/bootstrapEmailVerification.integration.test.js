import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import helpers from './helpers.js';
import db from './testDatabase.js';
import { createFirstSuperadmin } from '../../scripts/superadmin-bootstrap.js';
import { createFirstSaaSOwner } from '../../scripts/saas-owner-bootstrap.js';
import { createFirstOwner } from '../../scripts/owner-bootstrap.js';

const BOOTSTRAP_PASSWORD = 'BootstrapOnlyTest123!';

beforeAll(() => {
  const configured = new URL(process.env.DATABASE_URL || '');
  if (process.env.NODE_ENV !== 'test'
    || !['127.0.0.1', 'localhost'].includes(configured.hostname)
    || configured.port !== '5433'
    || configured.pathname !== '/identifikte_test') {
    throw new Error('Refusing bootstrap integration tests outside 127.0.0.1:5433/identifikte_test');
  }
  helpers.prepareDatabase();
});

beforeEach(async () => {
  await helpers.resetDatabase();
});

afterAll(async () => {
  await helpers.resetDatabase();
  await db.pool.end();
});

describe('provisioned account email verification', () => {
  it('creates verified, login-ready superadmin, SaaS owner, and owner accounts', async () => {
    const input = (email, fullName) => ({ email, password: BOOTSTRAP_PASSWORD, fullName });
    const superadmin = await createFirstSuperadmin(input('bootstrap-superadmin@example.test', 'Bootstrap Superadmin'));
    const saasOwner = await createFirstSaaSOwner(input('bootstrap-saas@example.test', 'Bootstrap SaaS Owner'));
    const owner = await createFirstOwner(input('bootstrap-owner@example.test', 'Bootstrap Owner'));

    for (const account of [superadmin, saasOwner, owner]) {
      expect(account.email_verified_at).toBeTruthy();
      expect(account.organization_id).toBe('00000000-0000-0000-0000-000000000001');
      const login = await request(app).post('/api/auth/login').send({ email: account.email, password: BOOTSTRAP_PASSWORD });
      expect(login.status).toBe(200);
      expect(login.body.data.user.role).toBe(account.role);
    }
  });

  it('keeps an ordinary account pending until it completes email verification', async () => {
    const organization = await db.query(
      `INSERT INTO organizations (name, active_plan_id)
       SELECT 'Unverified signup fixture', id FROM plans WHERE plan_code = 'standard'
       RETURNING id`
    );
    const user = await helpers.createUser({
      email: 'unverified-signup@example.test',
      password: BOOTSTRAP_PASSWORD,
      fullName: 'Unverified Signup',
      role: 'admin',
      organizationId: organization.rows[0].id,
      emailVerifiedAt: null,
    });

    expect(user.email_verified_at).toBeNull();
    const login = await request(app).post('/api/auth/login').send({ email: user.email, password: BOOTSTRAP_PASSWORD });
    expect(login.status).toBe(403);
    expect(login.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });
});
