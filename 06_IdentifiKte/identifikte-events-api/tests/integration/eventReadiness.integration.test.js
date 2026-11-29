import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import './setup.js';
const app = require('../../src/app');
const db = require('./testDatabase');
const helpers = require('./helpers');
let fixture, adminToken, staffToken;
beforeAll(() => helpers.prepareDatabase());
beforeEach(async () => {
  await helpers.resetDatabase(); fixture = await helpers.seedBaseFixtures();
  const login = async user => {
    const response = await request(app).post('/api/auth/login').send({ email: user.email, password: fixture.password });
    expect(response.status).toBe(200); return response.body.data.accessToken;
  };
  adminToken = await login(fixture.admin); staffToken = await login(fixture.staffUser);
});
afterAll(async () => { await helpers.resetDatabase(); await db.pool.end(); });
const endpoint = () => `/api/events/${fixture.paidEvent.id}/readiness`;
describe('event readiness HTTP boundary', () => {
  it('aggregates the event without changing participant data or codes', async () => {
    const snapshot = () => db.query('SELECT id,payment_status,qr_code,participant_profile_id,additional_data FROM registrations_base ORDER BY id');
    const before = (await snapshot()).rows;
    const response = await request(app).get(endpoint()).set('Authorization', `Bearer ${adminToken}`);
    expect(response.status).toBe(200); expect(response.headers['cache-control']).toContain('no-store');
    expect(response.body.data.event.id).toBe(fixture.paidEvent.id);
    expect(response.body.data.sections.map(section => section.id)).toEqual(['payments', 'emails', 'data', 'cards', 'team']);
    expect(JSON.stringify(response.body)).not.toContain('qr_code');
    expect((await snapshot()).rows).toEqual(before);
  });
  it('rejects unauthenticated and scanner-only accounts', async () => {
    expect((await request(app).get(endpoint())).status).toBe(401);
    expect((await request(app).get(endpoint()).set('Authorization', `Bearer ${staffToken}`)).status).toBe(403);
  });
});
