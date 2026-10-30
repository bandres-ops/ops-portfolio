import { describe, expect, it } from 'vitest';
const {
  normalizeCheckpoints,
  sanitizeSettings,
  updateCheckpoints,
  getCheckpoints,
  getSettings,
  updateSettings,
  assertTicketTypeChangesSafe,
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

  it('preserves an explicit attendance-control link without inferring one from similar names', () => {
    expect(normalizeCheckpoints([
      { id: 'geo-a', name: 'Entrada', attendanceControlId: 'control-b', lat: 1, lng: 2 },
      { id: 'geo-b', name: 'Entrada', lat: 1, lng: 2 },
    ])).toEqual([
      { id: 'geo-a', name: 'Entrada', description: '', lat: 1, lng: 2, radius: 50, attendanceControlId: 'control-b' },
      { id: 'geo-b', name: 'Entrada', description: '', lat: 1, lng: 2, radius: 50 },
    ]);
  });

  it('does not allow the same attendance roster to be linked to multiple geographic points', () => {
    expect(() => normalizeCheckpoints([
      { id: 'geo-a', attendanceControlId: 'control-a' },
      { id: 'geo-b', attendanceControlId: 'control-a' },
    ])).toThrowError(/un solo punto geográfico/i);
  });

  it('rejects attendance links to controls outside the event before saving location settings', async () => {
    const db = { query: async (sql) => {
      expect(sql).toContain('FROM attendance_controls');
      return { rows: [] };
    } };
    await expect(updateCheckpoints(db, 'event-1', [
      { id: 'geo-1', attendanceControlId: '123e4567-e89b-42d3-a456-426614174000' },
    ])).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_ATTENDANCE_LINK' });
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

  it('accepts supported ticket pricing modes and rejects unknown values or unsafe prices', () => {
    expect(sanitizeSettings({ ticket_pricing_mode: 'final_price', price: 10000.25 })).toEqual({
      ticket_pricing_mode: 'final_price', price: 10000.25,
    });
    expect(() => sanitizeSettings({ ticket_pricing_mode: 'buyer_pays_anything' })).toThrowError(/modalidad de precio/i);
    expect(() => sanitizeSettings({ price: 12.345 })).toThrowError(/hasta dos decimales/i);
    expect(() => sanitizeSettings({ price: -1 })).toThrowError(/entre \$0/i);
  });

  it('validates and normalizes multiple ticket types with independent prices, modes, and estimates', () => {
    expect(sanitizeSettings({ capacity: 250, ticket_types: [
      { id: 'general', name: 'General', quantity: '200', price: '10000', pricing_mode: 'final_price' },
      { id: 'vip', name: 'VIP', quantity: 50, price: 20000, pricing_mode: 'base_plus_platform_fee', payout_period: 'instant', estimated_rate: '6.29' },
    ] }).ticket_types).toEqual([
      { id: 'general', name: 'General', description: '', quantity: 200, price: 10000, pricing_mode: 'final_price', payout_period: '10-days', estimated_rate: null, active: true },
      { id: 'vip', name: 'VIP', description: '', quantity: 50, price: 20000, pricing_mode: 'base_plus_platform_fee', payout_period: 'instant', estimated_rate: 6.29, active: true },
    ]);
    expect(() => sanitizeSettings({ ticket_types: [{ id: 'a', name: 'General', quantity: 1, price: 1, pricing_mode: 'invalid' }] })).toThrowError(/nombre, precio, cantidad y modalidad/i);
    expect(() => sanitizeSettings({ ticket_types: [{ id: 'a', name: 'General', quantity: 1, price: 1, estimated_rate: 120 }] })).toThrowError(/nombre, precio, cantidad y modalidad/i);
  });

  it('prevents deleting a ticket identity or reducing its capacity below historical registrations', async () => {
    const general = { id: 'general-id', name: 'General', price: 1000, quantity: 10, pricing_mode: 'final_price', active: true };
    const db = { query: async () => ({ rows: [{ count: 2 }] }) };
    await expect(assertTicketTypeChangesSafe(db, 'event-1', { ticket_types: [general] }, { capacity: 10, ticket_types: [{ id: 'vip-id', name: 'VIP', price: 2000, quantity: 8, pricing_mode: 'final_price', active: true }] }))
      .rejects.toMatchObject({ statusCode: 409, code: 'TICKET_TYPE_HAS_HISTORY' });
    await expect(assertTicketTypeChangesSafe(db, 'event-1', {}, { capacity: 1, ticket_types: [{ ...general, quantity: 1 }] }))
      .rejects.toMatchObject({ statusCode: 409, code: 'TICKET_CAPACITY_BELOW_SOLD' });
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
    const event = { id: 'event-1', name: 'Encuentro', slug: 'encuentro', status: 'draft', registration_mode: 'basic',
      start_date: '2026-12-07T22:00:00.000Z', end_date: '2026-12-08T06:00:00.000Z', settings: {} };
    const db = { query: async (sql, params) => {
      expect(sql).toContain('slug');
      expect(sql).toContain('registration_mode');
      expect(sql).toContain('status');
      expect(sql).toContain('start_date');
      expect(sql).toContain('end_date');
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
