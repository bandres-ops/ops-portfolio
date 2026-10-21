import { describe, expect, it } from 'vitest';
import {
  buildViewLocations,
  formatReverseGeocodeResult,
  getLocationStatus,
  getLatestLocationTimestamp,
  getStaffInsideCheckpoint,
  buildCheckpointPopupHtml,
} from '../mapUtils';

describe('mapUtils operational projections', () => {
  it('classifies location freshness consistently for the map UI', () => {
    const now = Date.parse('2026-08-25T12:00:00.000Z');
    expect(getLocationStatus({ timestamp: '2026-08-25T11:59:30Z' }, now)).toBe('active');
    expect(getLocationStatus({ timestamp: '2026-08-25T11:58:00Z' }, now)).toBe('active');
    expect(getLocationStatus({ timestamp: '2026-08-25T11:57:59Z' }, now)).toBe('stale');
    expect(getLocationStatus({ timestamp: '2026-08-25T11:50:00Z' }, now)).toBe('stale');
    expect(getLocationStatus({ timestamp: '2026-08-25T11:45:00Z' }, now)).toBe('stale');
    expect(getLocationStatus({ timestamp: '2026-08-25T11:30:00Z' }, now)).toBe('offline');
    expect(getLocationStatus({}, now)).toBe('offline');
  });

  it('labels HTTP location freshness separately from authentication or socket presence', () => {
    expect(getLocationStatus({ last_seen_at: '2026-08-25T11:59:00Z' }, Date.parse('2026-08-25T12:00:00Z'))).toBe('active');
    expect(getLocationStatus({ last_seen_at: '2026-08-25T11:50:00Z' }, Date.parse('2026-08-25T12:00:00Z'))).toBe('stale');
  });

  it('projects online staff first and sorts ties by name', () => {
    const now = Date.parse('2026-08-25T12:00:00Z');
    const locations = buildViewLocations([
      { staff_id: 'offline', full_name: 'Zoe', last_seen_at: '2026-08-25T11:55:00Z' },
      { staff_id: 'online-b', full_name: 'Bruno', last_seen_at: '2026-08-25T11:59:30Z' },
      { staff_id: 'online-a', full_name: 'Ana', last_seen_at: '2026-08-25T11:59:00Z' },
    ], now);

    expect(locations.map(({ staff_id }) => staff_id)).toEqual(['online-a', 'online-b', 'offline']);
    expect(locations[0].is_online).toBe(true);
    expect(locations[2].is_online).toBe(false);
    expect(locations[0].location_status_label).toBe('Ubicación reciente');
    expect(locations[2].location_status_label).toBe('Ubicación desactualizada');
  });

  it('returns the most recent timestamp using the page contract', () => {
    expect(getLatestLocationTimestamp([
      { last_seen_at: '2026-08-25T11:59:00Z' },
      { timestamp: '2026-08-25T12:00:00Z' },
    ])).toBe('2026-08-25T12:00:00Z');
  });

  it('keeps only staff inside the checkpoint radius', () => {
    const checkpoint = { lat: -34.6037, lng: -58.3816, radius: 100 };
    const inside = { staff_id: 'inside', latitude: -34.6037, longitude: -58.3816 };
    const outside = { staff_id: 'outside', latitude: -34.6049, longitude: -58.3816 };

    expect(getStaffInsideCheckpoint([inside, outside], checkpoint).map(({ staff_id }) => staff_id)).toEqual(['inside']);
  });

  it('shows attendance progress in the geographic checkpoint popup when a roster is linked', () => {
    const popup = buildCheckpointPopupHtml({
      name: 'Acceso general', radius: 40,
      attendanceSummary: { expected: 200, present: 199, pending: 1 },
    });
    expect(popup).toContain('Asistencia: 199/200 · 1 pendientes');
  });

  it('formats reverse geocoding as a readable address without coordinates', () => {
    expect(formatReverseGeocodeResult({
      address: { road: 'Av. Rivadavia', house_number: '1234', suburb: 'Caballito', city: 'Buenos Aires' },
    })).toBe('Av. Rivadavia 1234, Caballito, Buenos Aires');
  });
});
