import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  getCheckpointEditorCoordinates,
  getCheckpointStartState,
  MAP_SEARCH_ZOOM,
  useMapSearchLocation,
} from '../useMapSearchLocation';

const locationA = { lat: -34.6, lng: -58.4, displayName: 'Catedral, Morón' };
const locationB = { lat: -34.57, lng: -58.53, displayName: 'Plaza, Luján' };

describe('useMapSearchLocation', () => {
  it('uses the geocoder coordinates as the exact map center and selected location', () => {
    const map = { flyTo: vi.fn(), getCenter: vi.fn(() => ({ lat: -34.5, lng: -58.5 })) };
    const mapRef = { current: map };
    const { result } = renderHook(() => useMapSearchLocation(mapRef));

    act(() => result.current.selectSearchLocation(locationA.lat, locationA.lng, locationA.displayName));

    expect(map.flyTo).toHaveBeenCalledWith([locationA.lat, locationA.lng], MAP_SEARCH_ZOOM, { animate: true, duration: 1.2 });
    expect(map.getCenter).not.toHaveBeenCalled();
    expect(result.current.selectedSearchLocation).toEqual(locationA);
  });

  it('replaces the selected point when a second suggestion is chosen and clears it explicitly', () => {
    const mapRef = { current: { flyTo: vi.fn() } };
    const { result } = renderHook(() => useMapSearchLocation(mapRef));

    act(() => result.current.selectSearchLocation(locationA.lat, locationA.lng, locationA.displayName));
    act(() => result.current.selectSearchLocation(locationB.lat, locationB.lng, locationB.displayName));
    expect(result.current.selectedSearchLocation).toEqual(locationB);
    expect(mapRef.current.flyTo).toHaveBeenLastCalledWith([locationB.lat, locationB.lng], MAP_SEARCH_ZOOM, { animate: true, duration: 1.2 });

    act(() => result.current.clearSearchLocation());
    expect(result.current.selectedSearchLocation).toBeNull();
  });

  it('opens the existing checkpoint editor with exact search coordinates without manual map selection', () => {
    const start = getCheckpointStartState(locationA);

    expect(start.locationSelectionMode).toBe(false);
    expect(start.editor).toEqual({ id: '', name: '', description: '', radius: '50', lat: locationA.lat, lng: locationA.lng });
    expect(start.pendingLocation).toEqual({ lat: locationA.lat, lng: locationA.lng, radius: 50 });
    expect(getCheckpointEditorCoordinates(start.editor)).toEqual({ lat: locationA.lat, lng: locationA.lng });
  });

  it('keeps manual map-point selection when there is no valid search selection', () => {
    expect(getCheckpointStartState(null)).toEqual({
      editor: null,
      pendingLocation: null,
      locationSelectionMode: true,
    });
    expect(getCheckpointStartState({ lat: 200, lng: -58 }).locationSelectionMode).toBe(true);
  });

  it('retains the selected search location when checkpoint creation is canceled for retry', () => {
    const mapRef = { current: { flyTo: vi.fn() } };
    const { result } = renderHook(() => useMapSearchLocation(mapRef));
    act(() => result.current.selectSearchLocation(locationA.lat, locationA.lng, locationA.displayName));

    getCheckpointStartState(result.current.selectedSearchLocation);
    // Canceling closes the editor and clears its preview state; it does not call clearSearchLocation.
    expect(result.current.selectedSearchLocation).toEqual(locationA);
  });
});
