import { act, render, waitFor } from '@testing-library/react';
import { useRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OperationalMapCanvas from '../OperationalMapCanvas';
import { useMapViewport } from '../../../hooks/useMapViewport';

const fake = vi.hoisted(() => ({ maps: [], createMap: vi.fn() }));
vi.mock('leaflet.markercluster', () => ({}));
vi.mock('leaflet', () => {
  const layer = () => {
    const x = {};
    for (const name of [
      'addTo',
      'bindPopup',
      'bindTooltip',
      'on',
      'addLayer',
      'clearLayers',
      'extend',
      'pad',
    ])
      x[name] = vi.fn(() => x);
    return x;
  };
  return {
    default: {
      map: fake.createMap,
      tileLayer: layer,
      control: { zoom: layer },
      layerGroup: layer,
      circle: layer,
      marker: layer,
      divIcon: vi.fn((x) => x),
      polyline: layer,
      circleMarker: layer,
      latLngBounds: layer,
    },
  };
});
const points = [
  { staff_id: 'staff-1', full_name: 'Una persona', latitude: -34.6, longitude: -58.4, is_online: true },
  { staff_id: 'staff-2', full_name: 'Otra persona', latitude: -34.7, longitude: -58.3, is_online: true },
];
let callbacks;
beforeEach(() => {
  fake.maps.length = 0;
  fake.createMap.mockReset();
  fake.createMap.mockImplementation((container) => {
    const handlers = new Map();
    const map = {
      handlers,
      getContainer: () => container,
      setView: vi.fn(),
      fitBounds: vi.fn(),
      flyTo: vi.fn(),
      remove: vi.fn(),
      invalidateSize: vi.fn(),
      latLngToContainerPoint: vi.fn(() => ({ x: 50, y: 60 })),
    };
    map.setView.mockReturnValue(map);
    map.on = vi.fn((event, fn) => {
      handlers.set(event, fn);
      return map;
    });
    map.off = vi.fn((event, fn) => {
      if (handlers.get(event) === fn) handlers.delete(event);
      return map;
    });
    fake.maps.push(map);
    return map;
  });
  callbacks = Object.fromEntries(
    [
      'setPendingLocation',
      'setSelectionDraft',
      'setLocationSelectionMode',
      'setEditor',
      'setSelectedCheckpointId',
      'onIncidentSelect',
      'selectVehicle',
      'onRouteSelect',
      'focusStaff',
      'cancelLocationSelection',
    ].map((key) => [key, vi.fn()])
  );
});
function Harness({ staff = points, selecting = false }) {
  const mapInstanceRef = useRef(null);
  const viewport = useMapViewport('event-1');
  return (
    <OperationalMapCanvas
      {...callbacks}
      {...viewport}
      mapInstanceRef={mapInstanceRef}
      navigatorVisible={false}
      locationSelectionMode={selecting}
      selectionDraft={null}
      pendingLocation={null}
      selectedSearchLocation={null}
      visibleLayers={{ staff: true, checkpoints: true, routes: true, incidents: true, vehicles: true }}
      checkpoints={[]}
      mappedStaff={staff}
      selectedCheckpointId={null}
      incidents={[]}
      vehiclePositions={[]}
      vehicleTrail={[]}
      routes={[]}
      selectedRouteId={null}
      historyEnabled={false}
      routeGroups={[]}
      selectedStaffId={null}
      embedded={false}
    />
  );
}
describe('operational canvas lifecycle', () => {
  it('keeps one map and one initial viewport while new snapshot arrays redraw layers', async () => {
    const { rerender, unmount } = render(<Harness />);
    await waitFor(() => expect(fake.maps[0].fitBounds).toHaveBeenCalledOnce());
    rerender(<Harness staff={points.map((point) => ({ ...point }))} />);
    expect(fake.createMap).toHaveBeenCalledOnce();
    expect(fake.maps[0].fitBounds).toHaveBeenCalledOnce();
    unmount();
    expect(fake.maps[0].remove).toHaveBeenCalledOnce();
    expect(fake.maps[0].off).toHaveBeenCalledWith('dragstart', expect.any(Function));
  });
  it('attaches and removes selection handlers without remounting the map', async () => {
    const { rerender } = render(<Harness />);
    await waitFor(() => expect(fake.maps[0].fitBounds).toHaveBeenCalledOnce());
    rerender(<Harness selecting />);
    act(() => fake.maps[0].handlers.get('click')({ latlng: { lat: -34.123456789, lng: -58.123456789 } }));
    expect(callbacks.setEditor).toHaveBeenCalledWith(
      expect.objectContaining({ lat: -34.1234568, lng: -58.1234568 })
    );
    expect(callbacks.setLocationSelectionMode).toHaveBeenCalledWith(false);
    rerender(<Harness selecting={false} />);
    expect(fake.maps[0].handlers.has('click')).toBe(false);
    expect(fake.createMap).toHaveBeenCalledOnce();
  });
});
