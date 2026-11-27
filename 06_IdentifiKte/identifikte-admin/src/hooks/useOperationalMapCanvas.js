import { useRef } from 'react';
import { useState } from 'react';
import { useOperationalMapLifecycle } from './useOperationalMapLifecycle.js';
import { useOperationalMapPlacement } from './useOperationalMapPlacement.js';
import { useOperationalMapLayers } from './useOperationalMapLayers.js';
export function useOperationalMapCanvas({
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
}) {
  const mapRef = useRef(null);
  const [ready, setReady] = useState(false);

  const markerLayerRef = useRef(null);

  const routeLayerRef = useRef(null);

  const checkpointLayerRef = useRef(null);

  const incidentLayerRef = useRef(null);

  const vehicleLayerRef = useRef(null);

  const [selectionCursor, setSelectionCursor] = useState(null);
  useOperationalMapLifecycle({
    mapRef,
    mapInstanceRef,
    markerLayerRef,
    routeLayerRef,
    checkpointLayerRef,
    incidentLayerRef,
    vehicleLayerRef,
    markViewportControlled,
    setReady,
    navigatorVisible,
  });
  useOperationalMapPlacement({
    mapInstanceRef,
    locationSelectionMode,
    selectionDraft,
    setPendingLocation,
    setSelectionDraft,
    setLocationSelectionMode,
    setEditor,
    setSelectionCursor,
  });
  useOperationalMapLayers({
    mapInstanceRef,
    markerLayerRef,
    routeLayerRef,
    checkpointLayerRef,
    incidentLayerRef,
    vehicleLayerRef,
    ready,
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
  return { mapRef, selectionCursor };
}
