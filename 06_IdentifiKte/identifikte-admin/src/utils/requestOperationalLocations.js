import api from '../services/api';
import { HISTORY_WINDOW_HOURS } from './mapUtils';
export async function requestOperationalLocations({
  eventId,
  loadCheckpointSnapshot,
  includeHistory,
  vehiclesAllowed,
  canReadLocations,
}) {
  const requests = [api.get(`/api/events/${eventId}/locations`)];
  requests.push(loadCheckpointSnapshot());
  const historyIndex = includeHistory ? requests.length : -1;
  if (includeHistory) {
    requests.push(
      api.get(`/api/events/${eventId}/locations`, {
        params: { history: 'true', hours: HISTORY_WINDOW_HOURS },
      })
    );
  }
  const vehiclesIndex = vehiclesAllowed && canReadLocations ? requests.length : -1;
  if (vehiclesIndex !== -1) requests.push(api.get(`/api/events/${eventId}/operations/vehicles/positions`));

  const results = await Promise.allSettled(requests);
  return { results, historyIndex, vehiclesIndex };
}
