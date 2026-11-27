import { useEffect } from 'react';
import { paintOperationalPreview } from '../components/operations/layers/paintOperationalPreview.js';
import { paintOperationalCheckpoints } from '../components/operations/layers/paintOperationalCheckpoints.js';
import { paintOperationalIncidents } from '../components/operations/layers/paintOperationalIncidents.js';
import { paintOperationalVehicles } from '../components/operations/layers/paintOperationalVehicles.js';
import { paintOperationalVehicleTrail } from '../components/operations/layers/paintOperationalVehicleTrail.js';
import { paintOperationalRoutes } from '../components/operations/layers/paintOperationalRoutes.js';
import { paintOperationalHistory } from '../components/operations/layers/paintOperationalHistory.js';
import { paintOperationalStaff } from '../components/operations/layers/paintOperationalStaff.js';
import L from 'leaflet';
export function useOperationalMapLayers({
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
}) {
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markerLayer = markerLayerRef.current;
    const routeLayer = routeLayerRef.current;
    const checkpointLayer = checkpointLayerRef.current;
    const incidentLayer = incidentLayerRef.current;
    const vehicleLayer = vehicleLayerRef.current;
    if (!ready || !map || !markerLayer || !routeLayer || !checkpointLayer || !incidentLayer || !vehicleLayer)
      return;

    markerLayer.clearLayers();
    routeLayer.clearLayers();
    checkpointLayer.clearLayers();
    incidentLayer.clearLayers();
    vehicleLayer.clearLayers();

    paintOperationalPreview({ pendingLocation, selectedSearchLocation, checkpointLayer });

    paintOperationalCheckpoints({
      visibleLayers,
      checkpoints,
      mappedStaff,
      selectedCheckpointId,
      checkpointLayer,
      setSelectedCheckpointId,
    });

    paintOperationalIncidents({ visibleLayers, incidents, onIncidentSelect, incidentLayer });

    paintOperationalVehicles({ visibleLayers, vehiclePositions, selectVehicle, vehicleLayer });

    paintOperationalVehicleTrail({ visibleLayers, vehicleTrail, routeLayer });

    paintOperationalRoutes({ visibleLayers, routes, selectedRouteId, routeLayer, onRouteSelect });

    const points = mappedStaff.filter((location) => location.latitude != null && location.longitude != null);

    paintOperationalHistory({ visibleLayers, historyEnabled, routeGroups, routeLayer });

    paintOperationalStaff({ visibleLayers, points, markerLayer, selectedStaffId, focusStaff });

    if (!selectedSearchLocation && points.length > 0) {
      applyInitialViewport(() => {
        const bounds = L.latLngBounds(points.map((location) => [location.latitude, location.longitude]));
        if (checkpoints.length > 0) checkpoints.forEach((c) => bounds.extend([c.lat, c.lng]));
        if (points.length === 1 && checkpoints.length === 0)
          map.setView([points[0].latitude, points[0].longitude], 15);
        else map.fitBounds(bounds.pad(0.18), { animate: true });
      });
    }
  }, [
    ready,
    mapInstanceRef,
    setSelectedCheckpointId,
    historyEnabled,
    routeGroups,
    mappedStaff,
    vehiclePositions,
    vehicleTrail,
    checkpoints,
    incidents,
    routes,
    selectedRouteId,
    pendingLocation,
    selectedSearchLocation,
    selectedCheckpointId,
    selectedStaffId,
    visibleLayers,
    onIncidentSelect,
    onRouteSelect,
    applyInitialViewport,
    focusStaff,
    selectVehicle,
    checkpointLayerRef,
    incidentLayerRef,
    markerLayerRef,
    routeLayerRef,
    vehicleLayerRef,
  ]);
  return {};
}
