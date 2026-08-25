import { describe, expect, it } from 'vitest';
const {
  normalizeCheckpoints,
  sanitizeSettings,
  getCheckpoints,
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

  it('keeps only the existing allow-listed settings', () => {
    expect(sanitizeSettings({ capacity: 100, qr_secret: 'secret', injected: true })).toEqual({
      capacity: 100,
      qr_secret: 'secret',
    });
  });

  it('maps missing checkpoint events to the existing not-found error', async () => {
    const db = { query: async () => ({ rows: [] }) };
    await expect(getCheckpoints(db, 'missing-event')).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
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
