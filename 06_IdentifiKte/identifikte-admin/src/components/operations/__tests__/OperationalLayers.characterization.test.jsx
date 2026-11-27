import { act, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OperationalMapCanvas from '../OperationalMapCanvas';
import { useMapViewport } from '../../../hooks/useMapViewport';
import { normalizeLeafletCalls } from './fixtures/leafletFixture';
import { operationalScenarios } from './fixtures/operationalScenarios';

const fake = vi.hoisted(() => ({ calls: [] }));
vi.mock('leaflet.markercluster', () => ({}));
vi.mock('leaflet', async () => {
  const { createLeafletFixture } = await import('./fixtures/leafletFixture');
  return { default: createLeafletFixture(fake) };
});
// Shared popup formatting has its own tests; layer snapshots must not depend on timezone.
vi.mock('../../../utils/mapUtils', async importOriginal => ({
  ...await importOriginal(),
  formatTime: value => String(value || ''),
  buildPopupHtml: value => `Staff:${value.staff_id}`,
  buildCheckpointPopupHtml: value => `Checkpoint:${value.id}`,
}));

let callbacks;
beforeEach(() => {
  vi.useFakeTimers();
  fake.calls.length = 0;
  callbacks = Object.fromEntries([
    'setPendingLocation', 'setSelectionDraft', 'setLocationSelectionMode', 'setEditor',
    'setSelectedCheckpointId', 'onIncidentSelect', 'selectVehicle', 'onRouteSelect',
    'focusStaff', 'cancelLocationSelection',
  ].map(name => [name, vi.fn()]));
});
afterEach(() => vi.useRealTimers());

function Harness({ scenario }) {
  const mapInstanceRef = useRef(null);
  const viewport = useMapViewport('fixture-event');
  return <OperationalMapCanvas
    {...callbacks} {...viewport} mapInstanceRef={mapInstanceRef}
    navigatorVisible={false} locationSelectionMode={false} selectionDraft={null}
    pendingLocation={null} selectedSearchLocation={null}
    visibleLayers={{ staff: true, checkpoints: true, routes: true, incidents: true, vehicles: true }}
    checkpoints={[]} mappedStaff={[]} selectedCheckpointId={null} incidents={[]}
    vehiclePositions={[]} vehicleTrail={[]} routes={[]} selectedRouteId={null}
    historyEnabled={false} routeGroups={[]} selectedStaffId={null} embedded={false}
    {...operationalScenarios[scenario]}
  />;
}

describe('operational layer compatibility', () => {
  it.each(['full', 'hidden', 'preview'])('preserves Leaflet operations for %s', scenario => {
    render(<Harness scenario={scenario} />);
    act(() => vi.runOnlyPendingTimers());
    expect(normalizeLeafletCalls(fake.calls)).toMatchSnapshot();
    if (scenario === 'full') {
      act(() => {
        for (const [name, args] of [...fake.calls]) {
          if (name.endsWith('.on') && args[0] === 'click') args[1]();
        }
      });
      expect(callbacks.setSelectedCheckpointId).toHaveBeenCalledWith('cp-1');
      expect(callbacks.selectVehicle).toHaveBeenCalledWith(operationalScenarios.full.vehiclePositions[0]);
      expect(callbacks.onIncidentSelect).toHaveBeenCalledWith(operationalScenarios.full.incidents[0]);
      expect(callbacks.onRouteSelect).toHaveBeenCalledWith(operationalScenarios.full.routes[0]);
      expect(callbacks.focusStaff).toHaveBeenCalledTimes(2);
    }
  });
});
