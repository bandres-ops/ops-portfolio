import { afterEach, describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const { postLocation } = require('../../src/controllers/locationController');
const { isFreshLocationSample } = require('../../src/utils/locationFreshness');

describe('staff HTTP location checkpoint path', () => {
  afterEach(() => vi.restoreAllMocks());

  it('suppresses geofence transitions for stale, future, and invalid queued sample timestamps', () => {
    const now = Date.parse('2026-10-03T12:00:00.000Z');
    expect(isFreshLocationSample('2026-10-03T11:59:00.000Z', now)).toBe(true);
    expect(isFreshLocationSample('2026-10-03T11:57:59.999Z', now)).toBe(false);
    expect(isFreshLocationSample('2026-10-03T12:00:01.000Z', now)).toBe(false);
    expect(isFreshLocationSample('invalid', now)).toBe(false);
  });

  it('persists but does not geofence a delayed offline-queue sample', async () => {
    vi.spyOn(db, 'query')
      .mockResolvedValueOnce({ rows: [{ id: 'location-old', staff_id: 'staff-a', event_id: 'event-a', latitude: -34.6, longitude: -58.4, accuracy: 8, timestamp: new Date(Date.now() - 5 * 60_000).toISOString() }] })
      .mockResolvedValueOnce({ rows: [] });
    const geofenceTransaction = vi.spyOn(db, 'withTenantTransaction');
    const req = {
      params: { eventId: 'event-a' },
      body: { latitude: -34.6, longitude: -58.4, accuracy: 8, timestamp: new Date(Date.now() - 5 * 60_000).toISOString() },
      eventAccess: { staffId: 'staff-a', scope: 'staff' },
      user: { organizationId: 'org-a' },
      app: { get: () => null },
    };
    const res = { status: vi.fn(() => res), json: vi.fn() };

    await postLocation(req, res, vi.fn());

    expect(res.status).toHaveBeenCalledWith(201);
    expect(geofenceTransaction).not.toHaveBeenCalled();
  });

  it('runs persisted geofence detection for the existing HTTP location contract and emits the event scoped alert', async () => {
    const locationTimestamp = new Date(Date.now() - 30_000).toISOString();
    vi.spyOn(db, 'query')
      .mockResolvedValueOnce({ rows: [{ id: 'location-1', staff_id: 'staff-a', event_id: 'event-a', latitude: -34.6, longitude: -58.4, accuracy: 8, timestamp: locationTimestamp }] })
      .mockResolvedValueOnce({ rows: [] });
    const query = vi.fn((sql) => {
      if (sql.includes("SELECT settings->'checkpoints'")) return Promise.resolve({ rows: [{ checkpoints: [{ id: 'cp-a', name: 'Catedral', lat: -34.6, lng: -58.4, radius: 50 }] }] });
      if (sql.includes('SELECT checkpoint_id, is_inside FROM staff_geofence_status')) return Promise.resolve({ rows: [] });
      if (sql.includes('SELECT id, status, start_date, end_date, settings FROM events_base')) return Promise.resolve({ rows: [{ id: 'event-a', status: 'active', settings: { checkpoints: [{ id: 'cp-a', name: 'Catedral' }] } }] });
      if (sql.includes('SELECT full_name FROM staff')) return Promise.resolve({ rows: [{ full_name: 'Ale' }] });
      if (sql.includes('SELECT is_inside FROM staff_geofence_status')) return Promise.resolve({ rows: [] });
      if (sql.includes('INSERT INTO checkpoint_visits')) return Promise.resolve({ rows: [{ id: 'visit-a' }] });
      if (sql.includes("'CHECKPOINT_REACHED'")) return Promise.resolve({ rows: [{ id: 'operational-a' }] });
      if (sql.includes("'ROUTE_CHECKPOINT_REACHED'")) return Promise.resolve({ rows: [] });
      if (sql.includes('base_limits')) return Promise.resolve({ rows: [{ base_limits: { allows_automations: true, allows_checkpoints: true } }] });
      return Promise.resolve({ rows: [] });
    });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_organizationId, callback) => callback({ query }));
    const emitted = [];
    const io = { to: (room) => ({ emit: (name, payload) => emitted.push({ room, name, payload }) }) };
    const req = {
      params: { eventId: 'event-a' },
      body: { latitude: -34.6, longitude: -58.4, accuracy: 8, timestamp: locationTimestamp },
      eventAccess: { staffId: 'staff-a', scope: 'staff' },
      user: { organizationId: 'org-a' },
      app: { get: () => io },
    };
    const res = { status: vi.fn(() => res), json: vi.fn() };
    const next = vi.fn();

    await postLocation(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
    expect(query.mock.calls.some(([sql]) => sql.includes('INSERT INTO checkpoint_visits'))).toBe(true);
    expect(query.mock.calls.some(([sql]) => sql.includes("'CHECKPOINT_REACHED'"))).toBe(true);
    expect(emitted).toContainEqual(expect.objectContaining({
      room: 'event:event-a:locations',
      name: 'geofence:alert',
      payload: expect.objectContaining({ eventId: 'event-a', staffId: 'staff-a', staffName: 'Ale', checkpointId: 'cp-a', checkpointName: 'Catedral' }),
    }));
  });
});
