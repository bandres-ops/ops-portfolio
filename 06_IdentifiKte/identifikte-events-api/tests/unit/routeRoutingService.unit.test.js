import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const axios = require('axios');
const service = require('../../src/services/routeRoutingService');

describe('routeRoutingService', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  it('preserves ordered points and converts provider GeoJSON for Leaflet-compatible storage', async () => {
    process.env.ROUTING_PROVIDER_URL = 'https://routing.example.test';
    vi.spyOn(axios, 'get').mockResolvedValue({ status: 200, data: { code: 'Ok', routes: [{ geometry: { type: 'LineString', coordinates: [[-58.4, -34.6], [-58.39, -34.59], [-58.38, -34.58]] }, distance: 2400, duration: 480 }] } });

    const result = await service.calculateRoute({ points: [{ lng: -58.4, lat: -34.6 }, { lng: -58.38, lat: -34.58 }, { lng: -58.36, lat: -34.56 }] });

    expect(axios.get).toHaveBeenCalledWith(
      'https://routing.example.test/route/v1/driving/-58.4,-34.6;-58.38,-34.58;-58.36,-34.56',
      expect.objectContaining({ params: { overview: 'full', geometries: 'geojson', steps: 'false' } }),
    );
    expect(result.geometry.coordinates).toEqual([[-58.4, -34.6], [-58.39, -34.59], [-58.38, -34.58]]);
    expect(result.distanceMeters).toBe(2400);
    expect(result.durationSeconds).toBe(480);
  });

  it('fails safely when routing is not configured instead of returning a straight line', async () => {
    delete process.env.ROUTING_PROVIDER_URL;
    await expect(service.calculateRoute({ points: [[-58.4, -34.6], [-58.3, -34.5]] })).rejects.toMatchObject({ code: 'ROUTING_NOT_CONFIGURED', statusCode: 503 });
  });

  it('normalizes no-route and malformed provider responses', () => {
    expect(() => service.normalizeOsrmResponse({ code: 'NoRoute', routes: [] }, 'osrm')).toThrowError(expect.objectContaining({ code: 'ROUTE_NOT_FOUND' }));
    expect(() => service.normalizeOsrmResponse({ code: 'Ok', routes: [{ geometry: { type: 'Point', coordinates: [-58.4, -34.6] } }] }, 'osrm')).toThrowError(expect.objectContaining({ code: 'ROUTING_INVALID_RESPONSE' }));
  });
});
