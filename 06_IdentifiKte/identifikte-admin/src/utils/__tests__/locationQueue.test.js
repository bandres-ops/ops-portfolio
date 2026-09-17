import { describe, expect, it } from 'vitest';
import { createLocationEnvelope, enqueueLocation, isValidLocationEnvelope, locationQueueKey } from '../locationQueue';

describe('scoped offline location queue', () => {
  const identity = { organizationId: 'org-1', userId: 'staff-1', eventId: 'event-1' };

  it('names queues by organization, user, and event', () => {
    expect(locationQueueKey(identity)).toBe('identifikte:location:v1:org-1:staff-1:event-1');
    expect(locationQueueKey({ ...identity, eventId: 'event-2' })).not.toBe(locationQueueKey(identity));
  });

  it('rejects expired or incomplete envelopes', () => {
    const item = createLocationEnvelope({ ...identity, ping: { latitude: -34, longitude: -58, createdAt: Date.now() } });
    expect(isValidLocationEnvelope(item)).toBe(true);
    expect(isValidLocationEnvelope({ ...item, createdAt: Date.now() - (25 * 60 * 60 * 1000) })).toBe(false);
  });

  it('deduplicates queued pings', () => {
    const item = createLocationEnvelope({ ...identity, ping: { latitude: -34, longitude: -58, timestamp: 'now' } });
    expect(enqueueLocation([item], item)).toHaveLength(1);
  });
});
