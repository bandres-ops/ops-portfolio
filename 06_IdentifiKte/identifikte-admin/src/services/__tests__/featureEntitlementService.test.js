import { describe, expect, it } from 'vitest';
import { FEATURE_CODES, hasFeatureFromLimits } from '../featureEntitlementService';

describe('feature entitlements', () => {
  it('resolves LIVE_MAP from effective limits instead of plan names', () => {
    expect(hasFeatureFromLimits({ allows_live_map: false }, FEATURE_CODES.LIVE_MAP)).toBe(false);
    expect(hasFeatureFromLimits({ allows_live_map: true }, FEATURE_CODES.LIVE_MAP)).toBe(true);
  });

  it('supports custom enterprise limits and independent GPS fallback', () => {
    expect(hasFeatureFromLimits({ allows_live_map: true, allows_gps_tracking: false }, FEATURE_CODES.LIVE_MAP)).toBe(true);
    expect(hasFeatureFromLimits({ allows_live_map: true }, FEATURE_CODES.GPS_TRACKING)).toBe(true);
    expect(hasFeatureFromLimits({ allows_live_map: false, allows_gps_tracking: true }, FEATURE_CODES.GPS_TRACKING)).toBe(true);
  });
});
