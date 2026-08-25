import { describe, expect, it } from 'vitest';
import { enqueueLocation, removeLocation } from '../locationQueue';

const ping = { latitude: -34.6, longitude: -58.3, accuracy: 8, timestamp: '2026-08-24T20:00:00.000Z' };

describe('locationQueue', () => {
  it('deduplicates the same location before retrying', () => {
    const queue = enqueueLocation(enqueueLocation([], ping), { ...ping });
    expect(queue).toHaveLength(1);
  });

  it('removes only locations confirmed as sent', () => {
    const next = { ...ping, timestamp: '2026-08-24T20:01:00.000Z' };
    const queue = enqueueLocation(enqueueLocation([], ping), next);
    expect(removeLocation(queue, ping)).toEqual([next]);
  });

  it('keeps failed locations available for the next connectivity attempt', () => {
    expect(removeLocation([ping], { ...ping, timestamp: 'other' })).toEqual([ping]);
  });
});
