import { describe, expect, it } from 'vitest';
import { FEATURE_CODES, hasFeatureFromLimits } from '../featureEntitlementService';

describe('feature entitlements', () => {
  it('resolves LIVE_MAP from effective limits instead of plan names', () => {
    expect(hasFeatureFromLimits({ allows_live_map: false }, FEATURE_CODES.LIVE_MAP)).toBe(false);
    expect(hasFeatureFromLimits({ allows_live_map: true }, FEATURE_CODES.LIVE_MAP)).toBe(true);
  });

  it('keeps Live Operations independent from Vehicle Tracking', () => {
    expect(hasFeatureFromLimits({ allows_live_operations: true, allows_vehicle_tracking: false }, FEATURE_CODES.LIVE_OPERATIONS)).toBe(true);
    expect(hasFeatureFromLimits({ allows_live_operations: true, allows_vehicle_tracking: false }, FEATURE_CODES.VEHICLE_TRACKING)).toBe(false);
  });

  it('keeps Operational Analytics independently addressable', () => {
    expect(FEATURE_CODES.OPERATIONAL_ANALYTICS).toBe('OPERATIONAL_ANALYTICS');
    expect(hasFeatureFromLimits({ allows_operational_analytics: true }, FEATURE_CODES.OPERATIONAL_ANALYTICS)).toBe(true);
    expect(hasFeatureFromLimits({ allows_advanced_analytics: true }, FEATURE_CODES.OPERATIONAL_ANALYTICS)).toBe(true);
    expect(hasFeatureFromLimits({ allows_advanced_analytics: false }, FEATURE_CODES.OPERATIONAL_ANALYTICS)).toBe(false);
  });

  it('resolves FILE_UPLOADS from the backend entitlement key', () => {
    expect(FEATURE_CODES.FILE_UPLOADS).toBe('FILE_UPLOADS');
    expect(hasFeatureFromLimits({ allows_file_uploads: false }, FEATURE_CODES.FILE_UPLOADS)).toBe(false);
    expect(hasFeatureFromLimits({ allows_file_uploads: true }, FEATURE_CODES.FILE_UPLOADS)).toBe(true);
    expect(hasFeatureFromLimits({ FILE_UPLOADS: true }, FEATURE_CODES.FILE_UPLOADS)).toBe(false);
  });

  it('resolves ADVANCED_FORMS from the canonical backend entitlement key', () => {
    expect(FEATURE_CODES.ADVANCED_FORMS).toBe('ADVANCED_FORMS');
    expect(hasFeatureFromLimits({ allows_advanced_forms: false }, FEATURE_CODES.ADVANCED_FORMS)).toBe(false);
    expect(hasFeatureFromLimits({ allows_advanced_forms: true }, FEATURE_CODES.ADVANCED_FORMS)).toBe(true);
    expect(hasFeatureFromLimits({ ADVANCED_FORMS: true }, FEATURE_CODES.ADVANCED_FORMS)).toBe(false);
  });

  it('supports custom enterprise limits and independent GPS fallback', () => {
    expect(hasFeatureFromLimits({ allows_live_map: true, allows_gps_tracking: false }, FEATURE_CODES.LIVE_MAP)).toBe(true);
    expect(hasFeatureFromLimits({ allows_live_map: true }, FEATURE_CODES.GPS_TRACKING)).toBe(true);
    expect(hasFeatureFromLimits({ allows_live_map: false, allows_gps_tracking: true }, FEATURE_CODES.GPS_TRACKING)).toBe(true);
  });

  it('resolves CHECKPOINTS from the canonical backend limit', () => {
    expect(FEATURE_CODES.CHECKPOINTS).toBe('CHECKPOINTS');
    expect(hasFeatureFromLimits({ allows_checkpoints: false }, FEATURE_CODES.CHECKPOINTS)).toBe(false);
    expect(hasFeatureFromLimits({ allows_checkpoints: true }, FEATURE_CODES.CHECKPOINTS)).toBe(true);
    expect(hasFeatureFromLimits({ CHECKPOINTS: true }, FEATURE_CODES.CHECKPOINTS)).toBe(false);
    expect(hasFeatureFromLimits({ allows_checkpoints: false, allows_operational_tools: true }, FEATURE_CODES.CHECKPOINTS)).toBe(false);
  });

  it('does not grant operational features from the generic legacy flag', () => {
    const legacyOnly = { allows_operational_tools: true };

    expect(hasFeatureFromLimits(legacyOnly, FEATURE_CODES.OPERATION_GROUPS)).toBe(false);
    expect(hasFeatureFromLimits(legacyOnly, FEATURE_CODES.CHECKPOINTS)).toBe(false);
  });
});
