import { Preferences } from '@capacitor/preferences';

const MAX_QUEUED_LOCATIONS = 500;
export const LOCATION_QUEUE_TTL_MS = 24 * 60 * 60 * 1000;
export const locationQueueKey = ({ organizationId, userId, eventId } = {}) => {
  const parts = [organizationId, userId, eventId].map((value) => String(value || '').replace(/[^a-zA-Z0-9_-]/g, ''));
  return parts.every(Boolean) ? `identifikte:location:v1:${parts.join(':')}` : null;
};

export const createLocationEnvelope = ({ organizationId, userId, eventId, ping, createdAt = Date.now() } = {}) => ({
  version: 1,
  organizationId: String(organizationId),
  userId: String(userId),
  eventId: String(eventId),
  createdAt,
  ...ping,
});

export const isValidLocationEnvelope = (item, now = Date.now()) => Boolean(
  item?.version === 1 && item.organizationId && item.userId && item.eventId
  && Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude))
  && now - Number(item.createdAt) <= LOCATION_QUEUE_TTL_MS
);

export const clearLocationQueuesForUser = async ({ organizationId, userId } = {}) => {
  if (!organizationId || !userId) return;
  const cleanOrg = String(organizationId).replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanUser = String(userId).replace(/[^a-zA-Z0-9_-]/g, '');
  const prefix = `identifikte:location:v1:${cleanOrg}:${cleanUser}:`;
  const { keys = [] } = await Preferences.keys();
  await Promise.all(keys.filter((key) => key.startsWith(prefix)).map((key) => Preferences.remove({ key })));
};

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
