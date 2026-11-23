import { useRef } from 'react';
import { useMapSearchLocation } from './useMapSearchLocation';
import { useMapViewport } from './useMapViewport';
export function useOperationalMapReferences({ eventId }) {
  const mapInstanceRef = useRef(null);
  const layersButtonRef = useRef(null);
  const checkpointButtonRef = useRef(null);
  const teamButtonRef = useRef(null);
  const { selectedSearchLocation, selectSearchLocation, clearSearchLocation } =
    useMapSearchLocation(mapInstanceRef);
  const { applyInitialViewport, markViewportControlled } = useMapViewport(eventId);
  return {
    mapInstanceRef,
    layersButtonRef,
    checkpointButtonRef,
    teamButtonRef,
    selectedSearchLocation,
    selectSearchLocation,
    clearSearchLocation,
    applyInitialViewport,
    markViewportControlled,
  };
}
