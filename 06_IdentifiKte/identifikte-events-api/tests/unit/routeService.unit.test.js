import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { normalizeGeometry, normalizeCheckpointIds, TRANSITIONS } = require('../../src/services/routeService');

describe('routeService', () => {
  it('validates GeoJSON LineStrings and coordinates', () => {
    expect(normalizeGeometry({ type: 'LineString', coordinates: [[-58.4, -34.6], [-58.3, -34.5]] })).toEqual({ type: 'LineString', coordinates: [[-58.4, -34.6], [-58.3, -34.5]] });
    expect(() => normalizeGeometry({ type: 'Point', coordinates: [-58.4, -34.6] })).toThrow();
    expect(() => normalizeGeometry({ type: 'LineString', coordinates: [[-181, -34.6], [-58.3, -34.5]] })).toThrow();
  });

  it('requires unique ordered checkpoints and enforces lifecycle transitions', () => {
    expect(normalizeCheckpointIds(['cp-1', 'cp-2'])).toEqual(['cp-1', 'cp-2']);
    expect(() => normalizeCheckpointIds(['cp-1'])).toThrow();
    expect(() => normalizeCheckpointIds(['cp-1', 'cp-1'])).toThrow();
    expect(TRANSITIONS.DRAFT).toEqual(['ACTIVE', 'CANCELLED']);
    expect(TRANSITIONS.ACTIVE).toEqual(['COMPLETED', 'CANCELLED']);
  });
});
