import { describe, expect, it } from 'vitest';
const {
  normalizeCheckpoints,
  sanitizeSettings,
  getCheckpoints,
  getSettings,
  updateSettings,
} = require('../../src/services/eventSettingsService');

describe('eventSettingsService', () => {
  it('normalizes checkpoint defaults without changing the response shape', () => {
    expect(normalizeCheckpoints([{ id: 'gate-a', lat: '10.5', lng: 0 }])).toEqual([
      {
        id: 'gate-a',
        name: 'Sin nombre',
        description: '',
        lat: 10.5,
        lng: 0,
        radius: 50,
      },
    ]);
  });

  it('rejects a non-array checkpoint payload with the existing contract', () => {
    expect(() => normalizeCheckpoints({})).toThrowError('Checkpoints debe ser un array');
  });

  it('keeps only non-secret allow-listed settings and drops QR and injected secrets', () => {
    expect(sanitizeSettings({ capacity: 100, qr_secret: 'secret', injected: true })).toEqual({
      capacity: 100,
    });
  });

  it('keeps discovery opt-in and requires an explicit boolean', () => {
    expect(sanitizeSettings({ capacity: 10 })).toEqual({ capacity: 10 });
    expect(sanitizeSettings({ discoverable: true })).toEqual({ discoverable: true });
    expect(sanitizeSettings({ discoverable: false })).toEqual({ discoverable: false });
    expect(() => sanitizeSettings({ discoverable: 'true' })).toThrowError(/verdadera o falsa/);
  });

  it('accepts write-only Mercado Pago credentials and preserves the stored token when input is blank', () => {
    const current = { payment_methods: { mercado_pago: { enabled: true, access_token: 'stored-fixture', public_key: 'public-old', refresh_token: 'legacy-refresh-fixture', webhook_secret: 'legacy-webhook-fixture' } } };
    expect(sanitizeSettings({
      payment_methods: { mercado_pago: { enabled: true, access_token: '', access_token_configured: true, public_key: 'public-new', refresh_token: 'attacker-value' } },
    }, current)).toEqual({
      payment_methods: { mercado_pago: { enabled: true, access_token: 'stored-fixture', public_key: 'public-new', refresh_token: 'legacy-refresh-fixture', webhook_secret: 'legacy-webhook-fixture' } },
    });
  });

  it('rejects payment configuration changes by roles without payment-management permission', async () => {
    const db = {
      query: async (sql) => {
        if (sql.startsWith('SELECT * FROM events')) return { rows: [{ id: 'event-1', settings: { payment_methods: { mercado_pago: { enabled: false } } } }] };
        throw new Error('payment update should not be executed');
      },
    };
    await expect(updateSettings(db, 'event-1', { payment_methods: { mercado_pago: { enabled: true } } }))
      .rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });

  it('maps missing checkpoint events to the existing not-found error', async () => {
    const db = { query: async () => ({ rows: [] }) };
    await expect(getCheckpoints(db, 'missing-event')).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  });

  it('returns the slug and publication metadata needed to build the dashboard public link', async () => {
    const event = { id: 'event-1', name: 'Encuentro', slug: 'encuentro', status: 'draft', registration_mode: 'basic', settings: {} };
    const db = { query: async (sql, params) => {
      expect(sql).toContain('slug');
      expect(sql).toContain('registration_mode');
      expect(sql).toContain('status');
      expect(params).toEqual(['event-1']);
      return { rows: [event] };
    } };
    await expect(getSettings(db, 'event-1')).resolves.toEqual(event);
  });

  it('returns the before/after pair needed by the audit layer', async () => {
    const db = {
      query: async (_sql, params) => {
        if (params.length === 1) return { rows: [{ id: params[0], settings: {} }] };
        return { rows: [{ id: params[1], settings: { capacity: 10 } }] };
      },
    };

    await expect(updateSettings(db, 'event-1', { capacity: 10 })).resolves.toEqual({
      existingEvent: { id: 'event-1', settings: {} },
      event: { id: 'event-1', settings: { capacity: 10 } },
    });
  });
});
