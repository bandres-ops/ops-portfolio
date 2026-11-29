import crypto from 'node:crypto';
import request from 'supertest';
import sharp from 'sharp';
import { beforeAll, beforeEach, afterAll, describe, expect, it } from 'vitest';
import './setup.js';
const app = require('../../src/app');
const db = require('./testDatabase');
const helpers = require('./helpers');
let fixture, organizationId, superToken, adminToken;
const base = '/api/superadmin/commission-payments';
const auth = (method, url, token = superToken) => request(app)[method](url).set('Authorization', `Bearer ${token}`);
const payload = (extra = {}) => ({ organizationId, currency: 'ARS', amount: '40', method: 'bank_transfer',
  reference: crypto.randomUUID(), paidAt: '2026-11-01T12:00:00Z', idempotencyKey: crypto.randomUUID(), ...extra });
beforeAll(() => helpers.prepareDatabase());
beforeEach(async () => {
  await helpers.resetDatabase(); fixture = await helpers.seedBaseFixtures(); organizationId = fixture.admin.organization_id;
  const login = async user => {
    const result = await request(app).post('/api/auth/login').send({ email: user.email, password: fixture.password });
    expect(result.status).toBe(200); return result.body.data.accessToken;
  };
  superToken = await login(fixture.superadmin); adminToken = await login(fixture.admin);
  await db.query(`UPDATE registrations_base SET payment_status='paid',currency='ARS',ticket_price=1000,buyer_total=1000,
    base_amount=1000,identifikte_fee_percent=10,identifikte_fee_amount=100,
    additional_data=additional_data||'{"organization_commission_snapshot":{}}'::jsonb WHERE id=$1`, [fixture.pendingRegistration.id]);
});
afterAll(async () => { await helpers.resetDatabase(); await db.pool.end(); });

describe('manual organization commission HTTP, SQL and private proof boundary', () => {
  it('records a concurrent retry once, requires proof and reconciles a partial payment', async () => {
    const input = payload();
    const [a, b] = await Promise.all([auth('post', base).send(input), auth('post', base).send(input)]);
    expect([a.status, b.status]).toEqual([201, 201]); expect(a.body.data.id).toBe(b.body.data.id);
    const id = a.body.data.id;
    const query = `?organizationId=${organizationId}`;
    expect((await auth('post', `${base}/${id}/confirm`).send({ organizationId })).status).toBe(409);
    const proof = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#ffffff' } }).png().toBuffer();
    expect((await auth('post', `${base}/${id}/receipt${query}`).attach('file', proof, 'comprobante.png')).status).toBe(201);
    expect((await auth('post', `${base}/${id}/confirm`).send({ organizationId })).status).toBe(200);
    expect((await auth('post', `${base}/${id}/confirm`).send({ organizationId })).status).toBe(200);
    const account = await auth('get', `${base}${query}`);
    expect(account.headers['cache-control']).toContain('no-store');
    expect(account.body.data.balances.find(row => row.currency === 'ARS')).toMatchObject({ due: 60, collectedManual: 40 });
    expect((await db.query("SELECT COUNT(*)::int AS count FROM organization_commission_payment_history WHERE payment_id=$1 AND action='confirmed'", [id])).rows[0].count).toBe(1);
    expect((await auth('post', `${base}/${id}/reverse`).send({ organizationId, reason: 'Registro duplicado por corrección' })).status).toBe(200);
    expect((await auth('get', `${base}${query}`)).body.data.balances.find(row => row.currency === 'ARS').due).toBe(100);
    expect((await db.query('SELECT receipt_file_id FROM organization_commission_payments WHERE id=$1', [id])).rows[0].receipt_file_id).toBeTruthy();
  });
  it('makes the organization account read-only and refuses organization overrides', async () => {
    expect((await auth('post', base, adminToken).send(payload())).status).toBe(403);
    expect((await auth('get', '/api/organization/commission-payments', adminToken)).status).toBe(200);
    expect((await auth('get', `/api/organization/commission-payments?organizationId=${fixture.superadmin.organization_id}`, adminToken)).status).toBe(400);
    expect((await auth('post', '/api/organization/commission-payments', adminToken).send(payload())).status).toBe(404);
  });
  it('rejects changed idempotency requests and leaves participant money and QR untouched', async () => {
    const before = (await db.query('SELECT payment_status,qr_code,participant_profile_id FROM registrations_base WHERE id=$1', [fixture.pendingRegistration.id])).rows[0];
    const input = payload(); expect((await auth('post', base).send(input)).status).toBe(201);
    expect((await auth('post', base).send({ ...input, amount: '80' })).status).toBe(409);
    const after = (await db.query('SELECT payment_status,qr_code,participant_profile_id FROM registrations_base WHERE id=$1', [fixture.pendingRegistration.id])).rows[0];
    expect(after).toEqual(before);
  });
});
