import { useEffect, useRef, useState, useCallback } from 'react';
import { getCheckpointStartState } from './useMapSearchLocation';
import { claimNavigationRequest } from './useMapViewport';
export function useOperationalSelection({
  eventId,
  mapInstanceRef,
  markViewportControlled,
  selectedSearchLocation,
  clearSearchLocation,
  searchParams,
  setSearchParams,
  checkpointsAllowed,
  canUpdateCheckpoints,
  editor,
  setEditor,
  viewLocations,
  checkpoints,
  staffCommand,
  setHistoryEnabled,
}) {
  const [selectedStaffId, setSelectedStaffId] = useState(null);

  const [selectedCheckpointId, setSelectedCheckpointId] = useState(null);

  const lastStaffNavigationRef = useRef(null);

  const lastCheckpointNavigationRef = useRef(null);

  const [locationSelectionMode, setLocationSelectionMode] = useState(false);

  const [pendingLocation, setPendingLocation] = useState(null);

  const [selectionDraft, setSelectionDraft] = useState(null);
  const startNewCheckpoint = useCallback(() => {
    const startState = getCheckpointStartState(selectedSearchLocation);
    if (startState.locationSelectionMode) markViewportControlled();
    setEditor(startState.editor);
    setSelectionDraft(null);
    setPendingLocation(startState.pendingLocation);
    setLocationSelectionMode(startState.locationSelectionMode);
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('action');
        return next;
      },
      { replace: true }
    );
  }, [selectedSearchLocation, markViewportControlled, setEditor, setSearchParams]);

  const cancelLocationSelection = useCallback(() => {
    setLocationSelectionMode(false);
    setPendingLocation(null);
    if (selectionDraft) setEditor(selectionDraft);
    setSelectionDraft(null);
  }, [selectionDraft, setEditor]);

  const changeCheckpointLocation = useCallback(() => {
    if (!editor) return;
    setSelectionDraft(editor);
    setPendingLocation({
      lat: Number(editor.lat),
      lng: Number(editor.lng),
      radius: Number(editor.radius) || 50,
    });
    setEditor(null);
    setLocationSelectionMode(true);
  }, [editor, setEditor]);

  const focusCheckpoint = useCallback(
    (checkpoint) => {
      setSelectedCheckpointId(checkpoint?.id || null);
      if (!mapInstanceRef.current || checkpoint?.lat == null || checkpoint?.lng == null) return;
      markViewportControlled();
      mapInstanceRef.current.flyTo([checkpoint.lat, checkpoint.lng], 17, { animate: true, duration: 1.2 });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [mapInstanceRef, markViewportControlled]
  );

  const focusStaff = useCallback(
    (location) => {
      setSelectedStaffId(location.staff_id);
      if (location.latitude != null && location.longitude != null && mapInstanceRef.current) {
        markViewportControlled();
        mapInstanceRef.current.flyTo([location.latitude, location.longitude], 17, {
          animate: true,
          duration: 1.2,
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [mapInstanceRef, markViewportControlled]
  );
  useEffect(() => {
    if (searchParams.get('action') !== 'create-checkpoint' || !checkpointsAllowed || !canUpdateCheckpoints)
      return;
    startNewCheckpoint();
    // The action is consumed by startNewCheckpoint without forcing the list panel open.
  }, [searchParams, checkpointsAllowed, canUpdateCheckpoints, startNewCheckpoint]);
  useEffect(() => {
    if (!selectedStaffId && viewLocations.length) setSelectedStaffId(viewLocations[0].staff_id);
  }, [selectedStaffId, viewLocations]);
  useEffect(() => {
    const requestedStaffId = staffCommand?.staffId || searchParams.get('staff');
    if (!requestedStaffId) return;
    const requestKey =
      staffCommand?.commandId != null
        ? `command:${eventId}:${staffCommand.commandId}`
        : `query:${eventId}:${requestedStaffId}`;
    const location = viewLocations.find((item) => String(item.staff_id) === String(requestedStaffId));
    if (!location || !claimNavigationRequest(lastStaffNavigationRef, requestKey)) return;
    if (staffCommand?.history) setHistoryEnabled(true);
    focusStaff(location);
    // A monotonically increasing command id makes repeated focus actions explicit.
  }, [
    eventId,
    searchParams,
    staffCommand?.commandId,
    staffCommand?.staffId,
    staffCommand?.history,
    viewLocations,
    focusStaff,
    setHistoryEnabled,
  ]);
  useEffect(() => {
    const checkpointId = searchParams.get('checkpoint');
    if (!checkpointId) return;
    const checkpoint = checkpoints.find((item) => String(item.id) === String(checkpointId));
    if (!checkpoint || !claimNavigationRequest(lastCheckpointNavigationRef, `${eventId}:${checkpointId}`))
      return;
    focusCheckpoint(checkpoint);
  }, [checkpoints, eventId, searchParams, focusCheckpoint]);
  const clearCheckpointSelection = useCallback(() => {
    setPendingLocation(null);
    clearSearchLocation();
  }, [clearSearchLocation]);
  return {
    selectedStaffId,
    setSelectedStaffId,
    selectedCheckpointId,
    setSelectedCheckpointId,
    locationSelectionMode,
    setLocationSelectionMode,
    pendingLocation,
    setPendingLocation,
    selectionDraft,
    setSelectionDraft,
    startNewCheckpoint,
    cancelLocationSelection,
    changeCheckpointLocation,
    focusCheckpoint,
    focusStaff,
    clearCheckpointSelection,
  };
}
