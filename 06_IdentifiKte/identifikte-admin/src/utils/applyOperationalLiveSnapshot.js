import { buildLatestLocations } from './mapUtils';
export function applyOperationalLiveSnapshot({
  latestRes,
  setLocations,
  vehiclesResult,
  setVehiclePositions,
  checkpointSnapshot,
  applyCheckpointSnapshot,
}) {
  const nextLocations = buildLatestLocations(latestRes.data.data.locations || []);
  setLocations(nextLocations);
  if (vehiclesResult?.status === 'fulfilled')
    setVehiclePositions(vehiclesResult.value.data?.data?.items || []);

  if (checkpointSnapshot.status === 'fulfilled') applyCheckpointSnapshot(checkpointSnapshot.value);
}
