import { describe, expect, it } from 'vitest';

const { VEHICLE_TYPES, TRACKER_MODES, VEHICLE_STATUSES } = require('../../src/services/vehicleService');

describe('vehicle core policy', () => {
  it('uses controlled type, tracker and administrative status catalogs', () => {
    expect(VEHICLE_TYPES).toContain('AMBULANCE');
    expect(TRACKER_MODES).toEqual(['NONE', 'STAFF_PHONE']);
    expect(VEHICLE_STATUSES).toEqual(['ACTIVE', 'INACTIVE', 'OUT_OF_SERVICE']);
  });
});
