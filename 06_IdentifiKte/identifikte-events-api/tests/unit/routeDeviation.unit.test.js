import { describe, expect, it } from 'vitest';

const { distanceToLineString, parseLineString, ruleConfig, DEVIATION_DISTANCES, DEVIATION_DURATIONS } = require('../../src/services/routeDeviationService');

describe('route deviation geometry', () => {
  const line = { type: 'LineString', coordinates: [[-58.5, -34.6], [-58.5, -34.59]] };

  it('uses GeoJSON longitude/latitude order and measures the LineString', () => {
    expect(parseLineString(JSON.stringify(line))).toHaveLength(2);
    expect(distanceToLineString({ lat: -34.595, lng: -58.5 }, line)).toBeLessThan(1);
    expect(distanceToLineString({ lat: -34.595, lng: -58.498 }, line)).toBeGreaterThan(150);
  });

  it('rejects invalid geometry without throwing', () => {
    expect(parseLineString({ type: 'Point', coordinates: [-58.5, -34.6] })).toBeNull();
    expect(distanceToLineString({ lat: -34.6, lng: -58.5 }, null)).toBeNull();
  });

  it('keeps the controlled configuration catalog and defaults', () => {
    expect(DEVIATION_DISTANCES).toEqual([50, 100, 150, 250, 500]);
    expect(DEVIATION_DURATIONS).toEqual([30, 60, 120, 300]);
    expect(ruleConfig({ enabled: true, severity: 'WARNING', config: {} })).toMatchObject({ enabled: true, distanceMeters: 100, durationSeconds: 60 });
    expect(ruleConfig({ enabled: true, severity: 'WARNING', config: { distanceMeters: 999, durationSeconds: 1 } })).toMatchObject({ distanceMeters: 100, durationSeconds: 60 });
  });
});
