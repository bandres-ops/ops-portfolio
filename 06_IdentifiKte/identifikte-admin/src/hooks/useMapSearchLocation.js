import { useCallback, useState } from 'react';

export const MAP_SEARCH_ZOOM = 17;

export function getCheckpointEditorCoordinates(editor) {
  return { lat: Number(editor?.lat), lng: Number(editor?.lng) };
}

export function getCheckpointStartState(selectedSearchLocation) {
  const lat = Number(selectedSearchLocation?.lat);
  const lng = Number(selectedSearchLocation?.lng);
  const hasValidSearchLocation = Number.isFinite(lat) && lat >= -90 && lat <= 90
    && Number.isFinite(lng) && lng >= -180 && lng <= 180;

  if (!hasValidSearchLocation) {
    return {
      editor: null,
      pendingLocation: null,
      locationSelectionMode: true,
    };
  }

  return {
    editor: { id: '', name: '', description: '', radius: '50', lat, lng },
    pendingLocation: { lat, lng, radius: 50 },
    locationSelectionMode: false,
  };
}

export function useMapSearchLocation(mapInstanceRef) {
  const [selectedSearchLocation, setSelectedSearchLocation] = useState(null);

  const selectSearchLocation = useCallback((latitude, longitude, displayName) => {
    const lat = Number(latitude);
    const lng = Number(longitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setSelectedSearchLocation(null);
      return null;
    }

    const selected = { lat, lng, displayName: String(displayName || '') };
    mapInstanceRef.current?.flyTo([lat, lng], MAP_SEARCH_ZOOM, { animate: true, duration: 1.2 });
    setSelectedSearchLocation(selected);
    return selected;
  }, [mapInstanceRef]);

  const clearSearchLocation = useCallback(() => setSelectedSearchLocation(null), []);

  return { selectedSearchLocation, selectSearchLocation, clearSearchLocation };
}
