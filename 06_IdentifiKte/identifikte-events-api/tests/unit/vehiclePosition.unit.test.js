import { describe, expect, it } from 'vitest';
const { TRACKING_HEALTH, trackingHealth } = require('../../src/services/vehiclePositionService');

describe('vehicle position tracking health', () => {
  const now = Date.parse('2026-08-26T18:00:00.000Z');
  it('distinguishes missing tracker and tracker without first signal', () => {
    expect(trackingHealth({ trackerMode: 'NONE', trackerStaffId: null }, now)).toBe(TRACKING_HEALTH.NOT_CONFIGURED);
    expect(trackingHealth({ trackerMode: 'STAFF_PHONE', trackerStaffId: 'staff-1', timestamp: null }, now)).toBe(TRACKING_HEALTH.READY);
  });
  it('marks only a recent valid signal LIVE', () => {
    expect(trackingHealth({ trackerMode: 'STAFF_PHONE', trackerStaffId: 'staff-1', timestamp: '2026-08-26T17:59:00.000Z' }, now)).toBe(TRACKING_HEALTH.LIVE);
    expect(trackingHealth({ trackerMode: 'STAFF_PHONE', trackerStaffId: 'staff-1', timestamp: '2026-08-26T17:55:00.000Z' }, now)).toBe(TRACKING_HEALTH.STALE);
  });
  it('does not treat a future packet as live', () => {
    expect(trackingHealth({ trackerMode: 'STAFF_PHONE', trackerStaffId: 'staff-1', timestamp: '2026-08-26T18:01:00.000Z' }, now)).toBe(TRACKING_HEALTH.STALE);
  });
});
