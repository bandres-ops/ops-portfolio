import { useState } from 'react';
import { useCallback } from 'react';
import { useEffect } from 'react';
export function useOperationalNavigation({
  resolvedNavigatorMode,
  requestedPanel,
  showNavigator,
  setSearchParams,
  selectSearchLocation,
  markViewportControlled,
}) {
  const [expandedCheckpointHistoryId, setExpandedCheckpointHistoryId] = useState(null);
  const [expandedCheckpointDetailsId, setExpandedCheckpointDetailsId] = useState(null);

  const [activeTab, setActiveTab] = useState(
    resolvedNavigatorMode === 'checkpoints' || requestedPanel === 'checkpoints' ? 'checkpoints' : 'staff'
  );

  const [openMapMenu, setOpenMapMenu] = useState(null);
  const [visibleLayers, setVisibleLayers] = useState({
    staff: true,
    checkpoints: true,
    routes: true,
    incidents: true,
    vehicles: true,
  });

  const navigatorVisible = showNavigator && activeTab === 'checkpoints' && openMapMenu === 'checkpoints';
  const closeMapMenu = useCallback(() => setOpenMapMenu(null), []);

  useEffect(() => {
    const shouldOpenCheckpoints = resolvedNavigatorMode === 'checkpoints' || requestedPanel === 'checkpoints';
    setActiveTab(shouldOpenCheckpoints ? 'checkpoints' : 'staff');
    if (shouldOpenCheckpoints) setOpenMapMenu('checkpoints');
    else setOpenMapMenu((current) => (current === 'checkpoints' ? null : current));
  }, [requestedPanel, resolvedNavigatorMode]);

  const selectTab = useCallback(
    (tab) => {
      setActiveTab(tab);
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (tab === 'checkpoints') next.set('panel', 'checkpoints');
          else {
            next.delete('panel');
            next.delete('tab');
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const openCheckpointPanel = useCallback(() => selectTab('checkpoints'), [selectTab]);

  const closeCheckpointPanel = useCallback(() => {
    setOpenMapMenu((current) => (current === 'checkpoints' ? null : current));
    setActiveTab('staff');
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('panel');
        next.delete('tab');
        next.delete('action');
        return next;
      },
      { replace: true }
    );
  }, [setSearchParams]);

  const toggleCheckpointPanel = useCallback(() => {
    if (navigatorVisible) closeCheckpointPanel();
    else openCheckpointPanel();
  }, [navigatorVisible, closeCheckpointPanel, openCheckpointPanel]);

  const handleMapSearch = useCallback(
    (lat, lon, displayName) => {
      const selected = selectSearchLocation(lat, lon, displayName);
      if (selected) markViewportControlled();
    },
    [markViewportControlled, selectSearchLocation]
  );
  return {
    expandedCheckpointHistoryId,
    setExpandedCheckpointHistoryId,
    expandedCheckpointDetailsId,
    setExpandedCheckpointDetailsId,
    activeTab,
    openMapMenu,
    setOpenMapMenu,
    visibleLayers,
    setVisibleLayers,
    navigatorVisible,
    closeMapMenu,
    selectTab,
    closeCheckpointPanel,
    toggleCheckpointPanel,
    handleMapSearch,
  };
}
