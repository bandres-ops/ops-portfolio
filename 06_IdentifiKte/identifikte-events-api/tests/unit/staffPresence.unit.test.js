import { describe, expect, it } from 'vitest';

const { isOperationalEvent, PRESENCE_OFFLINE_AFTER_SECONDS } = require('../../src/services/staffPresenceService');

describe('staff operational presence', () => {
  it('uses an explicit active event window', () => {
    const now = new Date('2026-08-26T12:00:00Z');
    expect(isOperationalEvent({ status: 'active', start_date: '2026-08-26T11:00:00Z', end_date: '2026-08-26T13:00:00Z' }, now)).toBe(true);
    expect(isOperationalEvent({ status: 'finished', start_date: null, end_date: null }, now)).toBe(false);
  });

  it('keeps a bounded, non-aggressive offline threshold', () => {
    expect(PRESENCE_OFFLINE_AFTER_SECONDS).toBeGreaterThanOrEqual(90);
  });
});
