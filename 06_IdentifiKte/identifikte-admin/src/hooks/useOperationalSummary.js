import { useMemo } from 'react';
import { groupHistoryByStaff } from '../utils/mapUtils';
import { getLatestLocationTimestamp } from '../utils/mapUtils';
import { useEffect } from 'react';
export function useOperationalSummary({
  viewLocations,
  historyEnabled,
  selectedStaffId,
  routePoints,
  onSnapshotChange,
  checkpoints,
  connected,
  loading,
}) {
  const visibleStaff = viewLocations;
  const mappedStaff = viewLocations;

  const routeGroups = useMemo(() => {
    if (!historyEnabled) return [];
    const visiblePoints = selectedStaffId
      ? routePoints.filter((point) => point.staff_id === selectedStaffId)
      : routePoints;
    return groupHistoryByStaff(visiblePoints);
  }, [historyEnabled, routePoints, selectedStaffId]);

  const activeCount = viewLocations.length;
  const onlineCount = viewLocations.filter((location) => location.is_online).length;
  const knownLocationCount = viewLocations.filter(
    (location) => location.latitude != null && location.longitude != null
  ).length;
  const lastUpdate = getLatestLocationTimestamp(viewLocations);

  useEffect(() => {
    onSnapshotChange?.({
      locations: viewLocations,
      checkpoints,
      activeCount,
      onlineCount,
      lastUpdate,
      connected,
      loading,
    });
  }, [
    activeCount,
    checkpoints,
    connected,
    lastUpdate,
    loading,
    onSnapshotChange,
    onlineCount,
    viewLocations,
  ]);
  return { visibleStaff, mappedStaff, routeGroups, activeCount, onlineCount, knownLocationCount, lastUpdate };
}
