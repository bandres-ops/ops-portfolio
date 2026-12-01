import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import './setup.js';
const app = require('../../src/app');
const db = require('./testDatabase');
const helpers = require('./helpers');
let fixture;
beforeAll(async () => {
  helpers.prepareDatabase();
  await helpers.resetDatabase();
  fixture = await helpers.seedBaseFixtures();
});
afterAll(async () => { await helpers.resetDatabase(); await db.pool.end(); });
describe('explicit policy acceptance on a freshly migrated database', () => {
  it('keeps consent empty until the authenticated user explicitly accepts', async () => {
    const before = await db.query('SELECT terms_accepted_version, privacy_accepted_version FROM users WHERE id=$1', [fixture.admin.id]);
    expect(before.rows[0]).toEqual({ terms_accepted_version: null, privacy_accepted_version: null });
    const body = { termsVersion: '2026-12', privacyVersion: '2026-12' };
    expect((await request(app).post('/api/auth/accept-terms').send(body)).status).toBe(401);
    const login = await request(app).post('/api/auth/login').send({ email: fixture.admin.email, password: fixture.password });
    const accepted = await request(app).post('/api/auth/accept-terms').set('Authorization', `Bearer ${login.body.data.accessToken}`).send(body);
    expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
    const after = await db.query('SELECT terms_accepted_version, privacy_accepted_version, terms_accepted_at, privacy_accepted_at FROM users WHERE id=$1', [fixture.admin.id]);
    expect(after.rows[0]).toMatchObject({ terms_accepted_version: body.termsVersion, privacy_accepted_version: body.privacyVersion });
    expect(after.rows[0].terms_accepted_at).toBeTruthy();
    expect(after.rows[0].privacy_accepted_at).toBeTruthy();
    const other = await db.query('SELECT terms_accepted_version FROM users WHERE id=$1', [fixture.staffUser.id]);
    expect(other.rows[0].terms_accepted_version).toBeNull();
  });
});
