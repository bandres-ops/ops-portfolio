import { useEffect } from 'react';
export function useOperationalMapPlacement({
  mapInstanceRef,
  locationSelectionMode,
  selectionDraft,
  setPendingLocation,
  setSelectionDraft,
  setLocationSelectionMode,
  setEditor,
  setSelectionCursor,
}) {
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !locationSelectionMode) return undefined;

    const handleMapClick = (event) => {
      const nextLocation = {
        lat: Number(event.latlng.lat.toFixed(7)),
        lng: Number(event.latlng.lng.toFixed(7)),
      };
      const nextEditor = {
        ...(selectionDraft || { id: '', name: '', description: '', radius: '50' }),
        ...nextLocation,
      };
      setPendingLocation({ ...nextLocation, radius: Number(nextEditor.radius) || 50 });
      setSelectionDraft(null);
      setLocationSelectionMode(false);
      setEditor(nextEditor);
    };

    const handleMouseMove = (event) => setSelectionCursor(map.latLngToContainerPoint(event.latlng));
    const clearCursor = () => setSelectionCursor(null);

    map.on('click', handleMapClick);
    map.on('mousemove', handleMouseMove);
    map.on('mouseout', clearCursor);
    return () => {
      map.off('click', handleMapClick);
      map.off('mousemove', handleMouseMove);
      map.off('mouseout', clearCursor);
      setSelectionCursor(null);
    };
  }, [
    mapInstanceRef,
    locationSelectionMode,
    selectionDraft,
    setEditor,
    setLocationSelectionMode,
    setPendingLocation,
    setSelectionDraft,
    setSelectionCursor,
  ]);
  return {};
}
