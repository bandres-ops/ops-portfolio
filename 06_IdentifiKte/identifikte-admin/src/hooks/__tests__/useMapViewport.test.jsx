import { act, renderHook } from '@testing-library/react';
import { useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { claimNavigationRequest, useMapViewport, watchUserMapInteraction } from '../useMapViewport';

function createMapContainer() {
  const container = document.createElement('div');
  container.innerHTML = '<div class="leaflet-control-zoom"><a class="leaflet-control-zoom-in"></a></div>';
  const listeners = new Map();
  return {
    container,
    map: {
      on: vi.fn((event, callback) => listeners.set(event, callback)),
      off: vi.fn(),
      getContainer: () => container,
      trigger: (event) => listeners.get(event)?.(),
    },
  };
}

describe('useMapViewport', () => {
  it('consumes a URL locate request once while allowing a later explicit request', () => {
    const lastRequest = { current: null };

    expect(claimNavigationRequest(lastRequest, 'query:staff-1')).toBe(true);
    expect(claimNavigationRequest(lastRequest, 'query:staff-1')).toBe(false);
    expect(claimNavigationRequest(lastRequest, 'command:2')).toBe(true);
  });

  it('applies the initial fit at most once when refreshed data gets new references', () => {
    const fitBounds = vi.fn();
    const { rerender } = renderHook(({ data }) => {
      const viewport = useMapViewport('event-1');
      if (data.length > 0) viewport.applyInitialViewport(() => fitBounds(data));
      return viewport;
    }, { initialProps: { data: [] } });

    rerender({ data: [{ id: 'staff-1' }] });
    rerender({ data: [{ id: 'staff-1', latitude: -34.6 }] });
    rerender({ data: [{ id: 'staff-1', latitude: -34.59 }] });
    expect(fitBounds).toHaveBeenCalledTimes(1);
  });

  it('does not repeat initial fit when equivalent polling data arrives in new arrays and objects', () => {
    const fitBounds = vi.fn();
    const { rerender } = renderHook(({ data }) => {
      const viewport = useMapViewport('event-1');
      const { applyInitialViewport } = viewport;
      useEffect(() => {
        if (data.length) applyInitialViewport(() => fitBounds());
      }, [data, applyInitialViewport]);
      return viewport;
    }, { initialProps: { data: [] } });

    rerender({ data: [{ staffId: 'staff-1', latitude: -34.6 }] });
    rerender({ data: [{ staffId: 'staff-1', latitude: -34.6 }] });
    expect(fitBounds).toHaveBeenCalledTimes(1);
  });

  it('keeps user zoom and pan in control through polling and realtime updates', () => {
    const { map, container } = createMapContainer();
    const { result } = renderHook(() => useMapViewport('event-1'));
    const markControlled = vi.fn(result.current.markViewportControlled);
    const cleanup = watchUserMapInteraction(map, markControlled);

    act(() => map.trigger('dragstart'));
    container.dispatchEvent(new WheelEvent('wheel'));
    container.dispatchEvent(new MouseEvent('dblclick'));
    container.querySelector('.leaflet-control-zoom-in').click();
    container.dispatchEvent(new KeyboardEvent('keydown', { key: '+' }));
    const touch = new Event('touchstart');
    Object.defineProperty(touch, 'touches', { value: [{}, {}] });
    container.dispatchEvent(touch);
    expect(markControlled).toHaveBeenCalledTimes(6);

    const fitBounds = vi.fn();
    act(() => result.current.applyInitialViewport(() => fitBounds([{ staffId: 'staff-1', latitude: -34.6 }])));
    expect(fitBounds).not.toHaveBeenCalled();
    cleanup();
    expect(map.off).toHaveBeenCalledWith('dragstart', markControlled);
  });

  it('allows explicit search and locate navigation, then blocks refresh-driven fitting', () => {
    const flyTo = vi.fn();
    const fitBounds = vi.fn();
    const { result, rerender } = renderHook(({ data }) => {
      const viewport = useMapViewport('event-1');
      if (data.length > 0) viewport.applyInitialViewport(() => fitBounds(data));
      return viewport;
    }, { initialProps: { data: [] } });

    act(() => {
      result.current.markViewportControlled();
      flyTo([-34.6, -58.4], 17);
    });
    rerender({ data: [{ staffId: 'staff-1', latitude: -34.61 }] });
    expect(flyTo).toHaveBeenCalledWith([-34.6, -58.4], 17);
    expect(fitBounds).not.toHaveBeenCalled();
  });

  it('allows explicit locate requests while keeping the location stable through refreshes', () => {
    const flyTo = vi.fn();
    const fitBounds = vi.fn();
    const { result, rerender } = renderHook(({ data }) => {
      const viewport = useMapViewport('event-1');
      if (data.length) viewport.applyInitialViewport(() => fitBounds(data));
      return viewport;
    }, { initialProps: { data: [{ id: 'initial' }] } });

    act(() => {
      result.current.markViewportControlled();
      flyTo([-34.61, -58.62], 17);
    });
    rerender({ data: [{ id: 'initial', latitude: -34.6 }, { id: 'new' }] });
    expect(flyTo).toHaveBeenCalledWith([-34.61, -58.62], 17);
    expect(fitBounds).toHaveBeenCalledTimes(1);
  });

  it('keeps a searched address centered after polling refreshes', () => {
    const flyTo = vi.fn();
    const fitBounds = vi.fn();
    const locationA = [-34.6, -58.4];
    const { result, rerender } = renderHook(({ data }) => {
      const viewport = useMapViewport('event-1');
      if (data.length) viewport.applyInitialViewport(() => fitBounds(data));
      return viewport;
    }, { initialProps: { data: [] } });

    act(() => {
      result.current.markViewportControlled();
      flyTo(locationA, 17);
    });
    rerender({ data: [{ staffId: 'staff-1', latitude: -34.61 }] });
    rerender({ data: [{ staffId: 'staff-1', latitude: -34.62 }] });
    expect(flyTo).toHaveBeenCalledWith(locationA, 17);
    expect(fitBounds).not.toHaveBeenCalled();
  });

  it('locks manual checkpoint placement against later data and checkpoint changes', () => {
    const fitBounds = vi.fn();
    const updateMarkers = vi.fn();
    const { result, rerender } = renderHook(({ data }) => {
      const viewport = useMapViewport('event-1');
      updateMarkers(data);
      viewport.applyInitialViewport(() => fitBounds(data));
      return viewport;
    }, { initialProps: { data: [{ type: 'staff' }] } });

    act(() => result.current.markViewportControlled());
    rerender({ data: [{ type: 'staff', latitude: -34.6 }, { type: 'checkpoint', lat: -34.61 }] });
    expect(updateMarkers).toHaveBeenCalledTimes(2);
    expect(fitBounds).toHaveBeenCalledTimes(1);
  });

  it('updates realtime markers without moving center or zoom', () => {
    const map = { getCenter: vi.fn(() => [-34.6, -58.6]), getZoom: vi.fn(() => 17) };
    const updateMarkers = vi.fn();
    const fitBounds = vi.fn();
    const { result, rerender } = renderHook(({ locations }) => {
      const viewport = useMapViewport('event-1');
      updateMarkers(locations);
      if (locations.length) viewport.applyInitialViewport(() => fitBounds(locations));
      return viewport;
    }, { initialProps: { locations: [{ staffId: 'staff-1', latitude: -34.6 }] } });
    const centerBefore = map.getCenter();
    const zoomBefore = map.getZoom();

    act(() => result.current.markViewportControlled());
    rerender({ locations: [{ staffId: 'staff-1', latitude: -34.61 }] });
    expect(updateMarkers).toHaveBeenCalledTimes(2);
    expect(map.getCenter()).toEqual(centerBefore);
    expect(map.getZoom()).toBe(zoomBefore);
    expect(fitBounds).toHaveBeenCalledTimes(1);
  });

  it('does not auto-fit when a checkpoint is added by a data refresh', () => {
    const fitBounds = vi.fn();
    const updateLayers = vi.fn();
    const { result, rerender } = renderHook(({ data }) => {
      const viewport = useMapViewport('event-1');
      updateLayers(data);
      if (data.length) viewport.applyInitialViewport(() => fitBounds(data));
      return viewport;
    }, { initialProps: { data: [{ type: 'staff', id: 'staff-1' }] } });

    act(() => result.current.markViewportControlled());
    rerender({ data: [{ type: 'staff', id: 'staff-1' }, { type: 'checkpoint', id: 'checkpoint-1' }] });
    expect(updateLayers).toHaveBeenCalledTimes(2);
    expect(fitBounds).toHaveBeenCalledTimes(1);
  });

  it('allows an initial fit only until a user pan or explicit locate takes control', () => {
    const fitBounds = vi.fn();
    const { result, rerender } = renderHook(({ data }) => {
      const viewport = useMapViewport('event-1');
      viewport.applyInitialViewport(() => fitBounds(data));
      return viewport;
    }, { initialProps: { data: [{ id: 'initial-team' }] } });

    expect(fitBounds).toHaveBeenCalledTimes(1);
    act(() => result.current.markViewportControlled());
    rerender({ data: [{ id: 'initial-team' }, { id: 'new-checkpoint' }] });
    expect(fitBounds).toHaveBeenCalledTimes(1);
  });
});
