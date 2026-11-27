import { useOperationalSummary } from './useOperationalSummary.js';
import { useOperationalNavigation } from './useOperationalNavigation.js';
import { useOperationalMapReferences } from './useOperationalMapReferences.js';
import { useOperationalAccess } from './useOperationalAccess.js';

import { useOperationalCheckpoints } from './useOperationalCheckpoints';
import { useOperationalLocations } from './useOperationalLocations';
import { useOperationalSelection } from './useOperationalSelection';
import { useCallback } from 'react';

import { getStaffInsideCheckpoint as getStaffInsideCheckpointData } from '../utils/mapUtils';
export function useOperationalMapController({
  navigatorMode,
  routes,
  embedded,
  staffCommand,
  onSnapshotChange,
  onCreateRoute,
}) {
  const access = useOperationalAccess({ navigatorMode });
  const {
    eventId,
    navigate,
    searchParams,
    setSearchParams,
    requestedPanel,
    resolvedNavigatorMode,
    showNavigator,
    toast,
    checkpointsStatus,
    checkpointsAllowed,
    vehiclesAllowed,
    canUpdateCheckpoints,
    canReadLocations,
    canManageRoutes,
  } = access;

  const mapReferences = useOperationalMapReferences({ eventId });
  const {
    mapInstanceRef,
    selectedSearchLocation,
    selectSearchLocation,
    clearSearchLocation,
    markViewportControlled,
  } = mapReferences;

  const checkpointData = useOperationalCheckpoints({
    eventId,
    checkpointsStatus,
    checkpointsAllowed,
    canManageRoutes,
    canUpdateCheckpoints,
    routes,
    toast,
  });
  const {
    checkpoints,
    editor,
    setEditor,
    setCheckpointError,
    loadCheckpointSnapshot,
    applyCheckpointSnapshot,
    submitCheckpoint,
  } = checkpointData;
  const locationData = useOperationalLocations({
    eventId,
    embedded,
    vehiclesAllowed,
    canReadLocations,
    toast,
    loadCheckpointSnapshot,
    applyCheckpointSnapshot,
    setCheckpointError,
  });
  const { routePoints, historyEnabled, setHistoryEnabled, loading, connected, viewLocations } = locationData;
  const selectionData = useOperationalSelection({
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
  });
  const { selectedStaffId, clearCheckpointSelection } = selectionData;
  const handleCheckpointSubmit = useCallback(
    (event) => {
      event.preventDefault();
      return submitCheckpoint(editor, clearCheckpointSelection);
    },
    [submitCheckpoint, editor, clearCheckpointSelection]
  );

  const navigation = useOperationalNavigation({
    resolvedNavigatorMode,
    requestedPanel,
    showNavigator,
    setSearchParams,
    selectSearchLocation,
    markViewportControlled,
  });
  const { setVisibleLayers } = navigation;

  const summary = useOperationalSummary({
    viewLocations,
    historyEnabled,
    selectedStaffId,
    routePoints,
    onSnapshotChange,
    checkpoints,
    connected,
    loading,
  });

  const toggleLayer = (layer) => {
    setVisibleLayers((current) => ({ ...current, [layer]: !current[layer] }));
  };

  const createRoute = () => {
    if (!vehiclesAllowed) {
      navigate(`/event/${eventId}/operations/routes`);
      return;
    }
    if (onCreateRoute) onCreateRoute();
    else navigate(`/event/${eventId}/operations/routes?action=create`);
  };

  const getStaffInsideCheckpoint = (checkpoint) => {
    return getStaffInsideCheckpointData(viewLocations, checkpoint);
  };
  return {
    ...access,
    ...mapReferences,
    ...checkpointData,
    ...locationData,
    ...selectionData,
    ...navigation,
    ...summary,
    handleCheckpointSubmit,
    toggleLayer,
    createRoute,
    getStaffInsideCheckpoint,
  };
}
