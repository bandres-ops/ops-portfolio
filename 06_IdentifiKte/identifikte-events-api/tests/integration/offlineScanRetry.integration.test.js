import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import './setup.js';
import app from '../../src/app.js';
import database from './testDatabase.js';
import helpers from './helpers.js';
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const { JWT_SECRET } = require('../../src/config/env');
let fixtures, payload;
const scan = () => request(app).post(`/api/events/${fixtures.paidEvent.id}/scanner/scan`).set({ Authorization: `Bearer ${jwt.sign({
  id: fixtures.staffUser.id, role: fixtures.staffUser.role, email: fixtures.staffUser.email,
  organizationId: fixtures.staffUser.organization_id, tokenVersion: 0,
}, JWT_SECRET, { expiresIn: '1h', issuer: 'identifikte-api', audience: 'identifikte-admin' })}` }).send(payload);
const clearFault = async () => {
  await database.query('DROP TRIGGER IF EXISTS f04_scan_insert ON scans');
  await database.query('DROP FUNCTION IF EXISTS f04_scan_insert()');
};
beforeAll(() => { helpers.assertTestDatabaseTarget(); helpers.prepareDatabase(); });
beforeEach(async () => {
  await clearFault(); await helpers.resetDatabase(); fixtures = await helpers.seedBaseFixtures();
  const secret = 'f04-synthetic-qr-key';
  await database.query("UPDATE events_base SET settings = settings || $2::jsonb WHERE id = $1", [fixtures.paidEvent.id, JSON.stringify({ qr_secret: secret })]);
  const organizationId = fixtures.admin.organization_id;
  const identity = await database.query('INSERT INTO participant_identities(created_in_organization_id) VALUES($1) RETURNING id', [organizationId]);
  const profile = await database.query('INSERT INTO organization_participant_profiles(organization_id,participant_identity_id,full_name) VALUES($1,$2,$3) RETURNING id', [organizationId, identity.rows[0].id, 'Retry participant']);
  const token = crypto.randomBytes(32).toString('hex');
  const code = 'idk:p1:' + token;
  await database.query('INSERT INTO participant_credentials(organization_id,participant_profile_id,token_hash,issued_by) VALUES($1,$2,$3,$4)', [organizationId, profile.rows[0].id, crypto.createHash('sha256').update(token).digest('hex'), fixtures.admin.id]);
  await database.query("UPDATE registrations_base SET participant_profile_id = $2, payment_status = 'paid' WHERE id = $1", [fixtures.pendingRegistration.id, profile.rows[0].id]);
  payload = { code, clientScanId: crypto.randomUUID(), offlineScannedAt: new Date().toISOString() };
});
afterAll(async () => { await clearFault(); await helpers.resetDatabase(); await database.pool.end(); });
const expectOneScan = async () => {
  const result = await database.query('SELECT client_scan_id FROM scans WHERE event_id = $1', [fixtures.paidEvent.id]);
  expect(result.rows).toEqual([{ client_scan_id: payload.clientScanId }]);
};
describe('offline scan idempotent retries', () => {
  it('does not duplicate an accepted scan when its first HTTP response is lost', async () => {
    expect((await scan()).body.data.status).toBe('valid'); // Simulate a client losing this response after commit.
    const replay = await scan();
    expect(replay.status).toBe(200);
    expect(replay.body.data).toMatchObject({ status: 'valid', idempotent: true, registration: { id: fixtures.pendingRegistration.id } });
    await expectOneScan();
  });
  it('retries the original UUID after a real database failure produces HTTP 500', async () => {
    await database.query(`CREATE FUNCTION f04_scan_insert() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Synthetic scan insert failure'; END $$`);
    await database.query('CREATE TRIGGER f04_scan_insert BEFORE INSERT ON scans FOR EACH ROW EXECUTE FUNCTION f04_scan_insert()');
    expect((await scan()).status).toBe(500);
    expect((await database.query('SELECT checked_in FROM registrations_base WHERE id = $1', [fixtures.pendingRegistration.id])).rows[0].checked_in).toBe(false);
    await clearFault();
    const retry = await scan();
    expect(retry.status).toBe(200); expect(retry.body.data.status).toBe('valid');
    await expectOneScan();
  });
  it('keeps only one scan when two deliveries of the same UUID overlap', async () => {
    const responses = await Promise.all([scan(), scan()]);
    expect(responses.every((response) => response.status === 200)).toBe(true);
    expect(responses.some((response) => response.body.data.status === 'valid')).toBe(true);
    await expectOneScan();
  });
});

