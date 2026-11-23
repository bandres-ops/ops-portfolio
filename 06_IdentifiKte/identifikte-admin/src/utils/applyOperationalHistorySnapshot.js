import { normalizeLocation } from './mapUtils';
export function applyOperationalHistorySnapshot({
  includeHistory,
  historyResult,
  setRoutePoints,
  setHistoryError,
}) {
  if (includeHistory && historyResult?.status === 'fulfilled') {
    const nextRoutePoints = (historyResult.value.data?.data?.locations || []).map(normalizeLocation);
    setRoutePoints(nextRoutePoints);
  } else if (includeHistory && historyResult?.status === 'rejected') {
    setRoutePoints([]);
    setHistoryError(
      historyResult.reason?.response?.data?.error?.message || 'No pudimos cargar el historial de recorridos.'
    );
  } else {
    setRoutePoints([]);
  }
}
