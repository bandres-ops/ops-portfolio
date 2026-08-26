import { describe, expect, it } from 'vitest';

const {
  OFFLINE_AFTER_MS,
  STOP_RADIUS_METERS,
  RESUME_RADIUS_METERS,
  STOP_MIN_DURATION_MS,
  distanceMeters,
} = require('../../src/services/vehicleTrackingService');

describe('vehicle tracking state policy', () => {
  it('keeps the offline and stop thresholds explicit and bounded', () => {
    expect(OFFLINE_AFTER_MS).toBe(2 * 60 * 1000);
    expect(STOP_RADIUS_METERS).toBe(30);
    expect(RESUME_RADIUS_METERS).toBeGreaterThan(STOP_RADIUS_METERS);
    expect(STOP_MIN_DURATION_MS).toBe(3 * 60 * 1000);
  });

  it('uses a radius for stops instead of a single speed sample', () => {
    const anchor = { lat: -34.6037, lng: -58.3816 };
    expect(distanceMeters(anchor, anchor)).toBe(0);
    expect(distanceMeters(anchor, { lat: -34.6037, lng: -58.3816 + 0.0002 })).toBeLessThan(STOP_RADIUS_METERS);
    expect(distanceMeters(anchor, { lat: -34.6037, lng: -58.3816 + 0.0005 })).toBeGreaterThan(RESUME_RADIUS_METERS);
  });
});
