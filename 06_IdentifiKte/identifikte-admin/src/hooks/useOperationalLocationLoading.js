import { applyOperationalHistorySnapshot } from '../utils/applyOperationalHistorySnapshot.js';
import { applyOperationalLiveSnapshot } from '../utils/applyOperationalLiveSnapshot.js';
import { readOperationalLocationResults } from '../utils/readOperationalLocationResults.js';
import { requestOperationalLocations } from '../utils/requestOperationalLocations.js';
import { useCallback } from 'react';

import { useEffect } from 'react';
export function useOperationalLocationLoading({
  historyEnabled,
  requestSequence,
  setLoading,
  setRefreshing,
  setError,
  setHistoryError,
  setCheckpointError,
  eventId,
  loadCheckpointSnapshot,
  vehiclesAllowed,
  canReadLocations,
  setLocations,
  setVehiclePositions,
  applyCheckpointSnapshot,
  setRoutePoints,
  toast,
  embedded,
}) {
  const fetchLocations = useCallback(
    async (showSpinner = true, includeHistory = historyEnabled) => {
      const request = ++requestSequence.current;
      if (showSpinner) setLoading(true);
      else setRefreshing(true);
      setError('');
      if (includeHistory) setHistoryError('');
      setCheckpointError('');

      try {
        const { results, historyIndex, vehiclesIndex } = await requestOperationalLocations({
          eventId,
          loadCheckpointSnapshot,
          includeHistory,
          vehiclesAllowed,
          canReadLocations,
        });
        if (request !== requestSequence.current) return;
        const { latestRes, checkpointSnapshot, historyResult, vehiclesResult } =
          readOperationalLocationResults({ results, includeHistory, historyIndex, vehiclesIndex });

        applyOperationalLiveSnapshot({
          latestRes,
          setLocations,
          vehiclesResult,
          setVehiclePositions,
          checkpointSnapshot,
          applyCheckpointSnapshot,
        });

        applyOperationalHistorySnapshot({ includeHistory, historyResult, setRoutePoints, setHistoryError });
      } catch (err) {
        if (request !== requestSequence.current) return;
        console.error(err);
        const message =
          err.response?.data?.error?.message || 'No se pudieron cargar las ubicaciones o checkpoints.';
        setError(message);
        toast.error(message);
      } finally {
        if (request === requestSequence.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [
      historyEnabled,
      eventId,
      loadCheckpointSnapshot,
      applyCheckpointSnapshot,
      vehiclesAllowed,
      canReadLocations,
      setCheckpointError,
      toast,
      requestSequence,
      setError,
      setHistoryError,
      setLoading,
      setLocations,
      setRefreshing,
      setRoutePoints,
      setVehiclePositions,
    ]
  );
  useEffect(() => {
    fetchLocations(true, historyEnabled);
    return () => {
      requestSequence.current += 1;
    };
  }, [fetchLocations, historyEnabled, requestSequence]);
  useEffect(() => {
    if (!embedded) return undefined;
    const fallbackRefresh = window.setInterval(() => {
      fetchLocations(false, historyEnabled);
    }, 30000);
    return () => window.clearInterval(fallbackRefresh);
    // The embedded Command Center owns the bounded fallback refresh.
  }, [embedded, fetchLocations, historyEnabled]);
  return { fetchLocations };
}
