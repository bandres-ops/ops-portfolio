import { useOperationalMapCanvas } from '../../hooks/useOperationalMapCanvas.js';

import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import { Button } from '../ui/Button';

import 'leaflet/dist/leaflet.css';

export default function OperationalMapCanvas({
  mapInstanceRef,
  markViewportControlled,
  navigatorVisible,
  locationSelectionMode,
  selectionDraft,
  setPendingLocation,
  setSelectionDraft,
  setLocationSelectionMode,
  setEditor,
  pendingLocation,
  selectedSearchLocation,
  visibleLayers,
  checkpoints,
  mappedStaff,
  selectedCheckpointId,
  setSelectedCheckpointId,
  incidents,
  onIncidentSelect,
  vehiclePositions,
  selectVehicle,
  vehicleTrail,
  routes,
  selectedRouteId,
  onRouteSelect,
  historyEnabled,
  routeGroups,
  selectedStaffId,
  focusStaff,
  applyInitialViewport,
  embedded,
  cancelLocationSelection,
}) {
  const { mapRef, selectionCursor } = useOperationalMapCanvas({
    mapInstanceRef,
    markViewportControlled,
    navigatorVisible,
    locationSelectionMode,
    selectionDraft,
    setPendingLocation,
    setSelectionDraft,
    setLocationSelectionMode,
    setEditor,
    pendingLocation,
    selectedSearchLocation,
    visibleLayers,
    checkpoints,
    mappedStaff,
    selectedCheckpointId,
    setSelectedCheckpointId,
    incidents,
    onIncidentSelect,
    vehiclePositions,
    selectVehicle,
    vehicleTrail,
    routes,
    selectedRouteId,
    onRouteSelect,
    historyEnabled,
    routeGroups,
    selectedStaffId,
    focusStaff,
    applyInitialViewport,
  });
  return (
    <div
      className={`relative min-h-[420px] w-full flex-1 z-0 ${embedded ? '' : 'h-[clamp(500px,64vh,680px)]'}`}
    >
      {locationSelectionMode && (
        <div role="status" aria-live="polite" className="absolute bottom-5 left-1/2 z-[401] -translate-x-1/2">
          <Button type="button" variant="secondary" size="compact" onClick={cancelLocationSelection}>
            Cancelar checkpoint
          </Button>
          <span className="sr-only">Mové el cursor y hacé click para ubicar el checkpoint</span>
        </div>
      )}
      <div
        ref={mapRef}
        className="absolute inset-0 z-0"
        style={{ cursor: locationSelectionMode ? 'none' : 'grab' }}
      />
      {locationSelectionMode && selectionCursor && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-[402] -translate-x-1/2 -translate-y-1/2"
          style={{ left: selectionCursor.x, top: selectionCursor.y }}
        >
          <span className="relative grid h-11 w-11 place-items-center rounded-full border-2 border-white bg-brand-primary shadow-[0_0_0_7px_rgba(0,232,135,.22),0_0_0_14px_rgba(0,232,135,.10),0_10px_28px_rgba(0,0,0,.45)]">
            <span className="h-3.5 w-3.5 rounded-full bg-[#07110D]" />
            <span className="absolute -bottom-7 whitespace-nowrap rounded-lg border border-brand-primary/30 bg-[#07110D]/95 px-2.5 py-1 text-[10px] font-bold text-brand-primary shadow-lg">
              Crear checkpoint aquí
            </span>
          </span>
        </div>
      )}
    </div>
  );
}
