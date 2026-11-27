export function readOperationalLocationResults({ results, includeHistory, historyIndex, vehiclesIndex }) {
  const latestResult = results[0];
  if (latestResult.status === 'rejected') throw latestResult.reason;
  const latestRes = latestResult.value;
  const checkpointSnapshot = results[1];
  const historyResult = includeHistory ? results[historyIndex] : null;
  const vehiclesResult = vehiclesIndex === -1 ? null : results[vehiclesIndex];
  return { latestRes, checkpointSnapshot, historyResult, vehiclesResult };
}
