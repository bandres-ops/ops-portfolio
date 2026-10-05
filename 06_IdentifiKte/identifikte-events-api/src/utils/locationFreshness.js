// Keep delayed offline-queue samples for history, but do not let them create
// new geofence transitions or present as current locations.
const LOCATION_ONLINE_WINDOW_MS = 2 * 60 * 1000;

const isFreshLocationSample = (timestamp, now = Date.now()) => {
  const sampleTime = new Date(timestamp).getTime();
  const ageMs = now - sampleTime;
  return Number.isFinite(sampleTime) && ageMs >= 0 && ageMs <= LOCATION_ONLINE_WINDOW_MS;
};

module.exports = { LOCATION_ONLINE_WINDOW_MS, isFreshLocationSample };
