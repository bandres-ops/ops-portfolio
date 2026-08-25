import { describe, expect, it } from 'vitest';
import { getConfiguredLimit, isWithinLimit } from '../../src/middleware/checkLimits';
import { hasFeatureFromLimits } from '../../src/services/billing/featureEntitlementService';

describe('Commercial plan model', () => {
  it('uses a per-event Standard capacity of 1000', () => {
    const limits = { max_attendees_per_event: 1000, events: -1 };
    expect(getConfiguredLimit(limits, 'attendees')).toBe(1000);
    expect(isWithinLimit(999 + 1, 1000)).toBe(true);
    expect(isWithinLimit(1000 + 1, 1000)).toBe(false);
    expect(getConfiguredLimit(limits, 'events')).toBe(-1);
  });

  it('uses a per-event Pro capacity of 10000 and enables advanced operation', () => {
    const limits = {
      max_attendees_per_event: 10000,
      events: -1,
      allows_free_events: true,
      allows_live_map: true,
      allows_file_uploads: true,
      allows_operational_tools: true,
      allows_advanced_analytics: true,
    };
    expect(isWithinLimit(10000, getConfiguredLimit(limits, 'attendees'))).toBe(true);
    expect(isWithinLimit(10001, getConfiguredLimit(limits, 'attendees'))).toBe(false);
    expect(hasFeatureFromLimits(limits, 'FREE_EVENTS')).toBe(true);
    expect(hasFeatureFromLimits(limits, 'LIVE_MAP')).toBe(true);
  });

  it('allows Enterprise overrides to define custom fee/capacity/features', () => {
    const limits = {
      max_attendees_per_event: 25000,
      marketplace_fee_percent: 2.25,
      allows_free_events: false,
      allows_live_map: true,
    };
    expect(getConfiguredLimit(limits, 'attendees')).toBe(25000);
    expect(limits.marketplace_fee_percent).toBe(2.25);
    expect(hasFeatureFromLimits(limits, 'LIVE_MAP')).toBe(true);
    expect(hasFeatureFromLimits(limits, 'FREE_EVENTS')).toBe(false);
  });
});
