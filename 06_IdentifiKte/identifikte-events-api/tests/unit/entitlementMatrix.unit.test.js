import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const {
  FEATURE_CODES,
  hasFeatureFromLimits,
  mergePlanLimits,
} = require('../../src/services/billing/featureEntitlementService');

// This is the product expectation table. Resolution and precedence remain in
// featureEntitlementService; the test never reimplements that resolver.
const COMMERCIAL_MATRIX = Object.freeze({
  STANDARD: Object.freeze({
    TICKET_SALES: true, QR: true, SCANNER: true, ESSENTIAL_ANALYTICS: true,
    BASIC_FORMS: true, FORMS: true, TICKET_TRANSFERS: true,
    FILE_UPLOADS: false, ADVANCED_FORMS: false, FREE_EVENTS: false, LIVE_MAP: false,
    GPS_TRACKING: false, CASHLESS: false, OPERATION_GROUPS: false, CHECKPOINTS: false, LIVE_OPERATIONS: false,
    VEHICLE_TRACKING: false, ADVANCED_ANALYTICS: false, OPERATIONAL_ANALYTICS: false,
    ADVANCED_EXPORTS: false, ADVANCED_BRANDING: false, AUTOMATIONS: false,
    ADVANCED_AUTOMATIONS: false, WHITE_LABEL: false, CUSTOM_INTEGRATIONS: false,
    OUTBOUND_WEBHOOKS: false, CUSTOM_EMAIL_SENDER: false,
  }),
  PRO: Object.freeze({
    TICKET_SALES: true, QR: true, SCANNER: true, ESSENTIAL_ANALYTICS: true,
    BASIC_FORMS: true, FORMS: true, FILE_UPLOADS: true, ADVANCED_FORMS: true,
    FREE_EVENTS: true, LIVE_MAP: true, GPS_TRACKING: true, CHECKPOINTS: true,
    CASHLESS: false, OPERATION_GROUPS: true,
    LIVE_OPERATIONS: true, ADVANCED_ANALYTICS: true, OPERATIONAL_ANALYTICS: true,
    ADVANCED_EXPORTS: true, ADVANCED_BRANDING: true, AUTOMATIONS: true,
    TICKET_TRANSFERS: true,
    VEHICLE_TRACKING: false, ADVANCED_AUTOMATIONS: false, WHITE_LABEL: false,
    CUSTOM_INTEGRATIONS: false, OUTBOUND_WEBHOOKS: false, CUSTOM_EMAIL_SENDER: false,
  }),
  ENTERPRISE: Object.freeze({
    TICKET_SALES: true, QR: true, SCANNER: true, ESSENTIAL_ANALYTICS: true,
    BASIC_FORMS: true, FORMS: true, FILE_UPLOADS: true, ADVANCED_FORMS: true,
    FREE_EVENTS: true, LIVE_MAP: true, GPS_TRACKING: true, CHECKPOINTS: true,
    LIVE_OPERATIONS: true, CASHLESS: true, OPERATION_GROUPS: true, VEHICLE_TRACKING: true, ADVANCED_ANALYTICS: true,
    OPERATIONAL_ANALYTICS: true, ADVANCED_EXPORTS: true, ADVANCED_BRANDING: true,
    AUTOMATIONS: true, ADVANCED_AUTOMATIONS: true, WHITE_LABEL: true,
    CUSTOM_INTEGRATIONS: true, OUTBOUND_WEBHOOKS: true, CUSTOM_EMAIL_SENDER: true,
    TICKET_TRANSFERS: true,
  }),
});

const allFeatureCodes = Object.values(FEATURE_CODES);
const expectedValue = (plan, feature) => COMMERCIAL_MATRIX[plan][feature] === true;

const limitsFor = (plan) => {
  const limits = {};
  for (const feature of allFeatureCodes) {
    const key = {
      TICKET_SALES: 'allows_ticket_sales', QR: 'allows_qr', SCANNER: 'allows_scanner',
      ESSENTIAL_ANALYTICS: 'allows_basic_reports', OPERATIONAL_ANALYTICS: 'allows_operational_analytics',
      BASIC_FORMS: 'allows_basic_forms', FORMS: 'allows_forms', FILE_UPLOADS: 'allows_file_uploads',
      ADVANCED_FORMS: 'allows_advanced_forms', FREE_EVENTS: 'allows_free_events', LIVE_MAP: 'allows_live_map',
      GPS_TRACKING: 'allows_gps_tracking', CASHLESS: 'allows_cashless', CHECKPOINTS: 'allows_checkpoints', LIVE_OPERATIONS: 'allows_live_operations',
      OPERATION_GROUPS: 'allows_operation_groups',
      VEHICLE_TRACKING: 'allows_vehicle_tracking', ADVANCED_ANALYTICS: 'allows_advanced_analytics',
      ADVANCED_EXPORTS: 'allows_advanced_exports', ADVANCED_BRANDING: 'allows_advanced_branding',
      AUTOMATIONS: 'allows_automations', ADVANCED_AUTOMATIONS: 'allows_advanced_automations',
      WHITE_LABEL: 'allows_white_label', CUSTOM_INTEGRATIONS: 'allows_custom_integrations',
      OUTBOUND_WEBHOOKS: 'allows_outbound_webhooks', CUSTOM_EMAIL_SENDER: 'allows_custom_email_sender',
      TICKET_TRANSFERS: 'allows_ticket_transfers',
    }[feature];
    if (key) limits[key] = expectedValue(plan, feature);
  }
  return limits;
};

describe('automated commercial entitlement matrix', () => {
  it.each(Object.entries(COMMERCIAL_MATRIX))('matches the canonical resolver for %s', (plan) => {
    const limits = limitsFor(plan);
    for (const feature of allFeatureCodes) {
      expect(hasFeatureFromLimits(limits, feature), `${plan}.${feature}`).toBe(expectedValue(plan, feature));
    }
  });

  it('fails when a registered commercial feature is missing from the expectation table', () => {
    expect(allFeatureCodes.filter((feature) => !Object.values(COMMERCIAL_MATRIX).every((plan) => (
      Object.prototype.hasOwnProperty.call(plan, feature)
    )))).toEqual([]);
  });

  it('keeps the permanent independence cases', () => {
    expect(hasFeatureFromLimits(limitsFor('PRO'), 'LIVE_OPERATIONS')).toBe(true);
    expect(hasFeatureFromLimits(limitsFor('PRO'), 'CASHLESS')).toBe(false);
    expect(hasFeatureFromLimits(limitsFor('ENTERPRISE'), 'CASHLESS')).toBe(true);
    expect(hasFeatureFromLimits(limitsFor('PRO'), 'VEHICLE_TRACKING')).toBe(false);
    expect(hasFeatureFromLimits(limitsFor('PRO'), 'ADVANCED_BRANDING')).toBe(true);
    expect(hasFeatureFromLimits(limitsFor('PRO'), 'WHITE_LABEL')).toBe(false);
    expect(hasFeatureFromLimits(limitsFor('PRO'), 'AUTOMATIONS')).toBe(true);
    expect(hasFeatureFromLimits(limitsFor('PRO'), 'ADVANCED_AUTOMATIONS')).toBe(false);
    expect(hasFeatureFromLimits(limitsFor('STANDARD'), 'FREE_EVENTS')).toBe(false);
    expect(hasFeatureFromLimits(limitsFor('STANDARD'), 'FILE_UPLOADS')).toBe(false);
    expect(hasFeatureFromLimits({ allows_free_events: true, allows_file_uploads: false }, 'FREE_EVENTS')).toBe(true);
    expect(hasFeatureFromLimits({ allows_free_events: false, allows_file_uploads: true }, 'FILE_UPLOADS')).toBe(true);
  });

  it('preserves null/missing inheritance and explicit decisions', () => {
    expect(hasFeatureFromLimits(mergePlanLimits({ allows_live_operations: true }, { allows_live_operations: null }), 'LIVE_OPERATIONS')).toBe(true);
    expect(hasFeatureFromLimits(mergePlanLimits({ allows_live_operations: false }, {}), 'LIVE_OPERATIONS')).toBe(false);
    expect(hasFeatureFromLimits(mergePlanLimits({ allows_live_operations: true }, { allows_live_operations: false }), 'LIVE_OPERATIONS')).toBe(false);
    expect(hasFeatureFromLimits(mergePlanLimits({ allows_live_operations: false }, { allows_live_operations: true }), 'LIVE_OPERATIONS')).toBe(true);
  });

  it('does not grant malformed overrides by truthiness', () => {
    for (const value of ['true', {}, [], 1]) {
      expect(hasFeatureFromLimits({ allows_live_operations: value }, 'LIVE_OPERATIONS')).toBe(false);
    }
  });

  it('covers the fixed downgrade/re-upgrade and runtime regression suites', () => {
    const root = path.resolve(__dirname, '..');
    const requiredSuites = [
      'domainTenantResolver.unit.test.js',
      'outboundWebhookExecutionEntitlement.unit.test.js',
      'automationWorkerEntitlement.unit.test.js',
      'customIntegrationsManagementEntitlement.unit.test.js',
      'liveOperationsChildEntitlement.unit.test.js',
      'operationalAnalyticsRoutesVehiclesIncidents.unit.test.js',
    ];
    for (const suite of requiredSuites) {
      expect(fs.existsSync(path.join(root, 'unit', suite)), suite).toBe(true);
    }
  });

  it('does not contain direct plan-string authorization checks in protected backend code', () => {
    const sourceRoot = path.resolve(__dirname, '../../src');
    const protectedDirectories = ['routes', 'middleware', 'controllers', 'services', 'workers'];
    const suspicious = [];
    const visit = (directory) => {
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const target = path.join(directory, entry.name);
        if (entry.isDirectory()) visit(target);
        else if (entry.name.endsWith('.js')) {
          const source = fs.readFileSync(target, 'utf8');
          if (/\b(?:plan|tier|planCode)\s*(?:===|!==|==|!=)\s*['"](?:standard|pro|enterprise)['"]/i.test(source)) {
            suspicious.push(path.relative(sourceRoot, target));
          }
        }
      }
    };
    for (const directory of protectedDirectories) visit(path.join(sourceRoot, directory));
    expect(suspicious).toEqual([]);
  });
});

export { COMMERCIAL_MATRIX };
