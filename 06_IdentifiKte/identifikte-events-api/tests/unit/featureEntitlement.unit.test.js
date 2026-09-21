import { describe, expect, it, vi, beforeEach } from 'vitest';
import { hasFeature, hasFeatureFromLimits, mergePlanLimits, createFeatureUnavailableError } from '../../src/services/billing/featureEntitlementService';
const db = require('../../src/config/database');

describe('Feature entitlements', () => {
  it('creates a structured feature error without exposing the internal code in its message', () => {
    const error = createFeatureUnavailableError('LIVE_MAP');
    expect(error.statusCode).toBe(403);
    expect(error.code).toBe('FEATURE_NOT_AVAILABLE');
    expect(error.feature).toBe('LIVE_MAP');
    expect(error.message).not.toContain('LIVE_MAP');
    expect(error.message).not.toContain('Pro');
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(db, 'query').mockResolvedValue({ rows: [] });
  });

  describe('FILE_UPLOADS is independent from FREE_EVENTS', () => {
    const combinations = [
      { allows_free_events: true, allows_file_uploads: false, uploads: false },
      { allows_free_events: false, allows_file_uploads: true, uploads: true },
      { allows_free_events: true, allows_file_uploads: true, uploads: true },
      { allows_free_events: false, allows_file_uploads: false, uploads: false },
    ];

    for (const combination of combinations) {
      it(`resolves uploads=${combination.uploads} for free_events=${combination.allows_free_events}, uploads=${combination.allows_file_uploads}`, () => {
        expect(hasFeatureFromLimits(combination, 'FILE_UPLOADS')).toBe(combination.uploads);
        expect(hasFeatureFromLimits(combination, 'FREE_EVENTS')).toBe(combination.allows_free_events);
      });
    }
  });

  it('Standard keeps core event operations and blocks advanced operations', () => {
    const limits = {
      allows_ticket_sales: true,
      allows_qr: true,
      allows_scanner: true,
      allows_basic_forms: true,
      allows_basic_reports: true,
      allows_basic_exports: true,
      allows_basic_branding: true,
      allows_file_uploads: false,
      allows_live_map: false,
      allows_advanced_analytics: false,
      allows_free_events: false,
    };

    expect(hasFeatureFromLimits(limits, 'ADVANCED_FORMS')).toBe(false);
    expect(hasFeatureFromLimits(limits, 'FILE_UPLOADS')).toBe(false);
    expect(hasFeatureFromLimits(limits, 'LIVE_MAP')).toBe(false);
    expect(hasFeatureFromLimits(limits, 'GPS_TRACKING')).toBe(false);
    expect(hasFeatureFromLimits(limits, 'FREE_EVENTS')).toBe(false);
    expect(limits.allows_scanner).toBe(true);
    expect(limits.allows_qr).toBe(true);
    expect(limits.allows_ticket_sales).toBe(true);
  });

  it('Pro allows map, GPS, files and free events from DB limits', async () => {
    db.query.mockResolvedValueOnce({ rows: [{ limits: {
      allows_live_map: true,
      allows_file_uploads: true,
      allows_free_events: true,
    } }] });

    await expect(hasFeature('org-pro', 'event-pro', 'LIVE_MAP')).resolves.toBe(true);
    expect(db.query).toHaveBeenCalledTimes(1);
  });

  it('Operational Analytics reuses the canonical advanced analytics entitlement', () => {
    expect(hasFeatureFromLimits({ allows_advanced_analytics: false }, 'OPERATIONAL_ANALYTICS')).toBe(false);
    expect(hasFeatureFromLimits({ allows_advanced_analytics: true }, 'OPERATIONAL_ANALYTICS')).toBe(true);
  });

  it('preserves canonical Pro checkpoints when an active source has sparse limits', () => {
    const limits = mergePlanLimits(
      { allows_operational_tools: true, allows_checkpoints: true },
      { marketplace_fee_percent: 5 },
      { allows_live_map: true }
    );

    expect(hasFeatureFromLimits(limits, 'CHECKPOINTS')).toBe(true);
  });

  it('merges base Pro limits with sparse subscription limits before resolving CHECKPOINTS', async () => {
    db.query.mockResolvedValueOnce({ rows: [{
      base_limits: { allows_checkpoints: true, allows_operational_tools: true },
      subscription_limits: { marketplace_fee_percent: 5 },
      event_limits: null,
      organization_overrides: {},
    }] });

    await expect(hasFeature('org-pro', 'event-pro', 'CHECKPOINTS')).resolves.toBe(true);
  });

  it('covers the canonical Standard, Pro and Enterprise entitlement model', () => {
    const featureCodes = [
      'FREE_EVENTS', 'FORMS', 'FILE_UPLOADS', 'ADVANCED_FORMS', 'LIVE_MAP',
      'GPS_TRACKING', 'CASHLESS', 'OPERATION_GROUPS', 'VEHICLE_TRACKING', 'CHECKPOINTS',
      'LIVE_OPERATIONS', 'ADVANCED_ANALYTICS', 'ADVANCED_EXPORTS',
      'ADVANCED_BRANDING', 'AUTOMATIONS', 'WHITE_LABEL', 'CUSTOM_INTEGRATIONS',
      'ADVANCED_AUTOMATIONS', 'TICKET_TRANSFERS',
    ];
    const standard = {
      allows_ticket_sales: true, allows_qr: true, allows_scanner: true,
      allows_basic_reports: true, allows_forms: true, allows_file_uploads: false,
      allows_live_map: false, allows_gps_tracking: false, allows_free_events: false,
      allows_advanced_forms: false, allows_cashless: false, allows_operation_groups: false,
      allows_vehicle_tracking: false, allows_checkpoints: false,
      allows_live_operations: false, allows_advanced_analytics: false,
      allows_advanced_exports: false, allows_advanced_branding: false,
      allows_automations: false, allows_white_label: false, allows_custom_integrations: false,
      allows_advanced_automations: false,
      allows_ticket_transfers: true,
    };
    const pro = {
      ...standard,
      allows_file_uploads: true, allows_live_map: true, allows_gps_tracking: true,
      allows_free_events: true, allows_advanced_forms: true, allows_cashless: false, allows_operation_groups: true,
      allows_vehicle_tracking: false, allows_checkpoints: true, allows_live_operations: true,
      allows_advanced_analytics: true, allows_advanced_exports: true, allows_advanced_branding: true,
      allows_automations: true,
      allows_advanced_automations: false,
    };
    const enterprise = { ...pro, allows_cashless: true, allows_vehicle_tracking: true, allows_advanced_automations: true, allows_white_label: true, allows_custom_integrations: true };

    const expectedStandard = Object.fromEntries(featureCodes.map((code) => [code,
      ['FORMS', 'TICKET_TRANSFERS'].includes(code) ? true : false]));
    const expectedPro = Object.fromEntries(featureCodes.map((code) => [code,
      !['CASHLESS', 'WHITE_LABEL', 'CUSTOM_INTEGRATIONS', 'VEHICLE_TRACKING', 'ADVANCED_AUTOMATIONS'].includes(code)]));
    const expectedEnterprise = Object.fromEntries(featureCodes.map((code) => [code, true]));

    for (const code of featureCodes) {
      expect(hasFeatureFromLimits(standard, code), `Standard ${code}`).toBe(expectedStandard[code]);
      expect(hasFeatureFromLimits(pro, code), `Pro ${code}`).toBe(expectedPro[code]);
      expect(hasFeatureFromLimits(enterprise, code), `Enterprise ${code}`).toBe(expectedEnterprise[code]);
    }
  });

  it('keeps advanced automation conditions Enterprise-only', () => {
    expect(hasFeatureFromLimits({ allows_advanced_automations: false }, 'ADVANCED_AUTOMATIONS')).toBe(false);
    expect(hasFeatureFromLimits({ allows_advanced_automations: true }, 'ADVANCED_AUTOMATIONS')).toBe(true);
  });

  it('keeps Ticket Transfers enabled for every commercial plan', () => {
    expect(hasFeatureFromLimits({ allows_ticket_transfers: true }, 'TICKET_TRANSFERS')).toBe(true);
    expect(hasFeatureFromLimits({ allows_ticket_transfers: false }, 'TICKET_TRANSFERS')).toBe(false);
  });

  it('allows an Enterprise override to disable a canonical feature explicitly', () => {
    expect(hasFeatureFromLimits({ allows_live_map: true, allows_gps_tracking: false }, 'GPS_TRACKING')).toBe(false);
    expect(hasFeatureFromLimits({ allows_operational_tools: true, allows_checkpoints: false }, 'CHECKPOINTS')).toBe(false);
  });

  it('does not use the generic operational flag as a master entitlement', () => {
    const legacyOnly = { allows_operational_tools: true };

    expect(hasFeatureFromLimits(legacyOnly, 'OPERATION_GROUPS')).toBe(false);
    expect(hasFeatureFromLimits(legacyOnly, 'VEHICLE_TRACKING')).toBe(false);
    expect(hasFeatureFromLimits(legacyOnly, 'CHECKPOINTS')).toBe(false);
    expect(hasFeatureFromLimits(legacyOnly, 'LIVE_OPERATIONS')).toBe(false);
  });

  it('keeps canonical values authoritative over any legacy value', () => {
    expect(hasFeatureFromLimits({ allows_checkpoints: true, allows_operational_tools: false }, 'CHECKPOINTS')).toBe(true);
    expect(hasFeatureFromLimits({ allows_checkpoints: false, allows_operational_tools: true }, 'CHECKPOINTS')).toBe(false);
    expect(hasFeatureFromLimits({ allows_vehicle_tracking: false, allows_operational_tools: true }, 'VEHICLE_TRACKING')).toBe(false);
  });

  it('treats null and missing boolean overrides as inherit', () => {
    expect(hasFeatureFromLimits(mergePlanLimits({ allows_live_operations: true }, { allows_live_operations: null }), 'LIVE_OPERATIONS')).toBe(true);
    expect(hasFeatureFromLimits(mergePlanLimits({ allows_live_operations: false }, { allows_live_operations: null }), 'LIVE_OPERATIONS')).toBe(false);
    expect(hasFeatureFromLimits(mergePlanLimits({ allows_live_operations: true }, {}), 'LIVE_OPERATIONS')).toBe(true);
    expect(hasFeatureFromLimits(mergePlanLimits({ allows_live_operations: false }, {}), 'LIVE_OPERATIONS')).toBe(false);
  });

  it('preserves explicit boolean decisions across layers', () => {
    expect(hasFeatureFromLimits(mergePlanLimits({ allows_live_operations: true }, { allows_live_operations: false }, { allows_live_operations: null }), 'LIVE_OPERATIONS')).toBe(false);
    expect(hasFeatureFromLimits(mergePlanLimits({ allows_live_operations: false }, { allows_live_operations: true }, { allows_live_operations: null }), 'LIVE_OPERATIONS')).toBe(true);
    expect(hasFeatureFromLimits(mergePlanLimits({ allows_live_operations: true }, { allows_live_operations: null }, { allows_live_operations: false }), 'LIVE_OPERATIONS')).toBe(false);
    expect(hasFeatureFromLimits(mergePlanLimits({ allows_live_operations: false }, { allows_live_operations: null }, { allows_live_operations: true }), 'LIVE_OPERATIONS')).toBe(true);
  });

  it('does not coerce malformed feature override values into access', () => {
    expect(hasFeatureFromLimits({ allows_live_operations: 'true' }, 'LIVE_OPERATIONS')).toBe(false);
    expect(hasFeatureFromLimits({ allows_live_operations: 1 }, 'LIVE_OPERATIONS')).toBe(false);
    expect(hasFeatureFromLimits({ allows_gps_tracking: 'true', allows_live_map: true }, 'GPS_TRACKING')).toBe(false);
  });

  it('keeps null numeric limits on the existing merge path', () => {
    expect(mergePlanLimits({ max_attendees: 100 }, { max_attendees: null }).max_attendees).toBeNull();
  });

  it('resolves raw JSON null overrides as inherited values', async () => {
    db.query.mockResolvedValueOnce({ rows: [{
      base_limits: { allows_automations: true },
      subscription_limits: null,
      event_limits: null,
      organization_overrides: { allows_automations: null },
    }] });
    await expect(hasFeature('org-pro', 'event-1', 'AUTOMATIONS')).resolves.toBe(true);
  });

  it('requires both analytics and vehicle entitlements for Vehicle Analytics', () => {
    const access = (limits) => hasFeatureFromLimits(limits, 'OPERATIONAL_ANALYTICS')
      && hasFeatureFromLimits(limits, 'VEHICLE_TRACKING');
    expect(access({ allows_advanced_analytics: false, allows_vehicle_tracking: true })).toBe(false);
    expect(access({ allows_advanced_analytics: true, allows_vehicle_tracking: false })).toBe(false);
    expect(access({ allows_advanced_analytics: true, allows_vehicle_tracking: true })).toBe(true);
  });
});
