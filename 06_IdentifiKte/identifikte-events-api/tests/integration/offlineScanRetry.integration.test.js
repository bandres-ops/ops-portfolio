import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import './setup.js';
import app from '../../src/app.js';
import database from './testDatabase.js';
import helpers from './helpers.js';
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const { JWT_SECRET } = require('../../src/config/env');
const { generateQrPayload } = require('../../src/services/qrCrypto');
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
  const code = generateQrPayload(fixtures.paidEvent.id, fixtures.pendingRegistration.id, secret);
  await database.query("UPDATE registrations_base SET qr_code = $2, payment_status = 'paid' WHERE id = $1", [fixtures.pendingRegistration.id, code]);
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
