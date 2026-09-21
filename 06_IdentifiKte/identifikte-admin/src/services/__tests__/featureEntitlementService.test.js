import { describe, expect, it } from 'vitest';
import { FEATURE_CODES, hasFeatureFromLimits } from '../featureEntitlementService';

describe('feature entitlements', () => {
  it('keeps the frontend registry aligned with the canonical backend feature keys', () => {
    expect(Object.values(FEATURE_CODES).sort()).toEqual([
      'ADVANCED_ANALYTICS',
      'ADVANCED_AUTOMATIONS',
      'ADVANCED_BRANDING',
      'ADVANCED_EXPORTS',
      'ADVANCED_FORMS',
      'AUTOMATIONS',
      'BASIC_FORMS',
      'CASHLESS',
      'CHECKPOINTS',
      'CUSTOM_EMAIL_SENDER',
      'CUSTOM_INTEGRATIONS',
      'ESSENTIAL_ANALYTICS',
      'FILE_UPLOADS',
      'FORMS',
      'FREE_EVENTS',
      'GPS_TRACKING',
      'LIVE_MAP',
      'LIVE_OPERATIONS',
      'OPERATIONAL_ANALYTICS',
      'OPERATION_GROUPS',
      'OUTBOUND_WEBHOOKS',
      'QR',
      'SCANNER',
      'TICKET_SALES',
      'TICKET_TRANSFERS',
      'VEHICLE_TRACKING',
      'WHITE_LABEL',
    ].sort());
  });

  it('keeps core ticketing, forms and essential analytics non-premium', () => {
    const coreLimits = {
      allows_ticket_sales: true,
      allows_qr: true,
      allows_scanner: true,
      allows_basic_forms: true,
      allows_forms: true,
      allows_basic_reports: true,
      allows_ticket_transfers: true,
    };

    for (const feature of [
      FEATURE_CODES.TICKET_SALES,
      FEATURE_CODES.QR,
      FEATURE_CODES.SCANNER,
      FEATURE_CODES.BASIC_FORMS,
      FEATURE_CODES.FORMS,
      FEATURE_CODES.ESSENTIAL_ANALYTICS,
      FEATURE_CODES.TICKET_TRANSFERS,
    ]) {
      expect(hasFeatureFromLimits(coreLimits, feature), feature).toBe(true);
    }
  });

  it('resolves LIVE_MAP from effective limits instead of plan names', () => {
    expect(hasFeatureFromLimits({ allows_live_map: false }, FEATURE_CODES.LIVE_MAP)).toBe(false);
    expect(hasFeatureFromLimits({ allows_live_map: true }, FEATURE_CODES.LIVE_MAP)).toBe(true);
  });

  it('keeps Live Operations independent from Vehicle Tracking', () => {
    expect(hasFeatureFromLimits({ allows_live_operations: true, allows_vehicle_tracking: false }, FEATURE_CODES.LIVE_OPERATIONS)).toBe(true);
    expect(hasFeatureFromLimits({ allows_live_operations: true, allows_vehicle_tracking: false }, FEATURE_CODES.VEHICLE_TRACKING)).toBe(false);
  });

  it('keeps Cashless Enterprise-only and independent from Live Operations', () => {
    expect(hasFeatureFromLimits({ allows_live_operations: true, allows_cashless: false }, FEATURE_CODES.CASHLESS)).toBe(false);
    expect(hasFeatureFromLimits({ allows_live_operations: false, allows_cashless: true }, FEATURE_CODES.CASHLESS)).toBe(true);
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
