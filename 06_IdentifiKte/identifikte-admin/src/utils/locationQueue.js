const MAX_QUEUED_LOCATIONS = 500;

export const locationKey = (ping = {}) => [
  ping.timestamp || '',
  Number(ping.latitude).toFixed(6),
  Number(ping.longitude).toFixed(6),
  ping.accuracy == null ? '' : Number(ping.accuracy).toFixed(2),
].join('|');

export const enqueueLocation = (queue = [], ping) => {
  const next = Array.isArray(queue) ? [...queue] : [];
  if (!ping || next.some((item) => locationKey(item) === locationKey(ping))) return next;
  next.push(ping);
  return next.slice(-MAX_QUEUED_LOCATIONS);
};

export const removeLocation = (queue = [], ping) => {
  const key = locationKey(ping);
  const index = queue.findIndex((item) => locationKey(item) === key);
  if (index < 0) return queue;
  return [...queue.slice(0, index), ...queue.slice(index + 1)];
};

export const MAX_LOCATION_QUEUE_SIZE = MAX_QUEUED_LOCATIONS;
