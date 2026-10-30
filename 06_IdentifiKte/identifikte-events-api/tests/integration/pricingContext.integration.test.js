import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import './setup.js';
import app from '../../src/app.js';
import database from './testDatabase.js';
import helpers from './helpers.js';
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../../src/config/env');
const { sanitizeIntegrationSettings } = require('../../src/services/eventSettingsService');
const { toAdminEventSettings } = require('../../src/dtos/eventSettingsDto');
let fixtures;
const headers = (user = fixtures.admin) => ({ Authorization: `Bearer ${jwt.sign({ id: user.id, role: user.role, email: user.email, organizationId: user.organization_id, tokenVersion: 0 }, JWT_SECRET, { expiresIn: '1h', issuer: 'identifikte-api', audience: 'identifikte-admin' })}` });
const get = (query = {}, user = fixtures.admin) => request(app).get('/api/organization/billing/pricing-context').query(query).set(headers(user));
beforeAll(() => { helpers.assertTestDatabaseTarget(); helpers.prepareDatabase(); });
beforeEach(async () => { await helpers.resetDatabase(); fixtures = await helpers.seedBaseFixtures(); });
afterAll(async () => { await helpers.resetDatabase(); await database.pool.end(); });
describe('authoritative organization pricing estimates', () => {
  it.each([0, 5, 8])('returns the organization commission %s including a zero override', async (fee) => {
    await database.query('UPDATE organizations SET plan_overrides = $2::jsonb WHERE id = $1', [fixtures.admin.organization_id, JSON.stringify({ marketplace_fee_percent: fee })]);
    const response = await get();
    expect(response.status).toBe(200);
    expect(response.body.data.feePercent).toBe(fee);
    expect(response.body.data.tariffCatalog.options.length).toBeGreaterThan(0);
  });
  it('resolves the effective event plan for editing', async () => {
    const response = await get({ eventId: fixtures.paidEvent.id });
    expect(response.status).toBe(200);
    expect(response.body.data.feePercent).toBeTypeOf('number');
  });
  it('lets global administrators preview the selected organization rather than their own', async () => {
    await database.query('UPDATE organizations SET plan_overrides = $2::jsonb WHERE id = $1', [fixtures.admin.organization_id, JSON.stringify({ marketplace_fee_percent: 5 })]);
    const response = await get({ adminId: fixtures.admin.id }, fixtures.superadmin);
    expect(response.status).toBe(200);
    expect(response.body.data.feePercent).toBe(5);
    expect((await get({}, fixtures.superadmin)).status).toBe(400);
  });
  it('rejects administrator impersonation and cross-tenant event access', async () => {
    expect((await get({ adminId: fixtures.superadmin.id })).status).toBe(403);
    await database.query('UPDATE events_base SET organization_id = $2 WHERE id = $1', [fixtures.freeEvent.id, fixtures.superadmin.organization_id]);
    expect((await get({ eventId: fixtures.freeEvent.id })).status).toBe(403);
  });
  it('requires authentication, an authorized role and valid identifiers', async () => {
    expect((await request(app).get('/api/organization/billing/pricing-context')).status).toBe(401);
    expect((await get({}, fixtures.staffUser)).status).toBe(403);
    expect((await get({ eventId: 'invalid' })).status).toBe(400);
  });
  it('round-trips the estimate preference without changing real payment methods', () => {
    const settings = { payment_methods: { manual_transfer: { enabled: true }, mercado_pago: { enabled: false } }, pricing_estimate_method: 'mercadopago' };
    expect(sanitizeIntegrationSettings(settings).pricing_estimate_method).toBe('mercadopago');
    expect(settings.payment_methods.mercado_pago.enabled).toBe(false);
    expect(toAdminEventSettings(settings).pricing_estimate_method).toBe('mercadopago');
    expect(() => sanitizeIntegrationSettings({ pricing_estimate_method: 'invalid' })).toThrow();
  });
  it('persists the selected estimate through the real settings endpoint', async () => {
    const path = `/api/events/${fixtures.freeEvent.id}/settings`;
    for (const method of ['mercadopago', 'manual_transfer']) {
      const response = await request(app).patch(path).set(headers()).send({ settings: { pricing_estimate_method: method } });
      expect(response.status).toBe(200);
      const loaded = await request(app).get(path).set(headers());
      expect(loaded.body.data.event.settings.pricing_estimate_method).toBe(method);
    }
    const invalid = await request(app).patch(path).set(headers()).send({ settings: { pricing_estimate_method: 'invalid' } });
    expect(invalid.status).toBe(400);
    const loaded = await request(app).get(path).set(headers());
    expect(loaded.body.data.event.settings.pricing_estimate_method).toBe('manual_transfer');
  });

});
