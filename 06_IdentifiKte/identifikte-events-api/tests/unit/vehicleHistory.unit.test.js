import { describe, expect, it } from 'vitest';
const { DEFAULT_WINDOW_MS, MAX_RANGE_MS, MAX_POINTS } = require('../../src/services/vehicleHistoryService');

describe('vehicle history bounds', () => {
  it('uses bounded defaults and a hard maximum', () => {
    expect(DEFAULT_WINDOW_MS).toBe(2 * 60 * 60 * 1000);
    expect(MAX_RANGE_MS).toBe(24 * 60 * 60 * 1000);
    expect(MAX_POINTS).toBe(2000);
  });
});
