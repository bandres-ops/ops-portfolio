import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useTelemetry } from '../useTelemetry';

describe('useTelemetry', () => {
  beforeEach(() => {
    vi.stubGlobal('navigator', {
      onLine: true,
      geolocation: {
        watchPosition: vi.fn().mockReturnValue(123),
        clearWatch: vi.fn(),
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('detects online/offline status changes', () => {
    const { result } = renderHook(() => useTelemetry());
    
    expect(result.current.isOnline).toBe(true);
    
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(result.current.isOnline).toBe(false);

    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(result.current.isOnline).toBe(true);
  });

  it('handles GPS tracking correctly', () => {
    const watchPositionMock = vi.fn((successCb) => {
      // Simulate successful GPS lock
      setTimeout(() => {
        successCb({
          coords: { latitude: -34.6, longitude: -58.4, accuracy: 10 },
          timestamp: 1000
        });
      }, 10);
      return 999;
    });

    vi.stubGlobal('navigator', {
      onLine: true,
      geolocation: {
        watchPosition: watchPositionMock,
        clearWatch: vi.fn(),
      },
    });

    const { result } = renderHook(() => useTelemetry());
    
    expect(result.current.gpsStatus).toBe('active');
  });
});
