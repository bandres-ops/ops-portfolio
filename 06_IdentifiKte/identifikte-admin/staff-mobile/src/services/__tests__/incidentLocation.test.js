import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { captureCurrentLocation } from '../incidentLocation';

describe('one-shot incident location', () => {
  beforeEach(() => {
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: vi.fn() } });
  });

  afterEach(() => vi.restoreAllMocks());

  it('captures one point without starting a tracking loop', async () => {
    navigator.geolocation.getCurrentPosition.mockImplementationOnce((success, _failure, options) => {
      expect(options).toMatchObject({ enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
      success({ coords: { latitude: -34.6, longitude: -58.4, accuracy: 12.7 } });
    });

    await expect(captureCurrentLocation()).resolves.toEqual({ latitude: -34.6, longitude: -58.4, accuracy: 12.7 });
    expect(navigator.geolocation.getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  it('propagates denied and timeout errors so the form can remain sendable', async () => {
    navigator.geolocation.getCurrentPosition.mockImplementationOnce((_success, failure) => failure({ code: 1 }));
    await expect(captureCurrentLocation()).rejects.toMatchObject({ code: 1 });
    navigator.geolocation.getCurrentPosition.mockImplementationOnce((_success, failure) => failure({ code: 3 }));
    await expect(captureCurrentLocation()).rejects.toMatchObject({ code: 3 });
  });
});
