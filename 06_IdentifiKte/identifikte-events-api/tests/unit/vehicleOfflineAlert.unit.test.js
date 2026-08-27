import { describe, expect, it } from 'vitest';

const { validateRuleInput, serializeRule, ALLOWED_THRESHOLDS, STOP_RULE_TYPE, DEFAULT_STOP_THRESHOLD_SECONDS } = require('../../src/services/vehicleOfflineAlertService');

describe('vehicle offline alerts', () => {
  it('accepts only the controlled threshold catalog and safe severities', () => {
    expect(validateRuleInput({ enabled: true, thresholdMinutes: 10, severity: 'warning' })).toMatchObject({ enabled: true, thresholdSeconds: 600, severity: 'WARNING' });
    expect(() => validateRuleInput({ thresholdMinutes: 0 })).toThrow();
    expect(() => validateRuleInput({ thresholdSeconds: 301 })).toThrow();
    expect(() => validateRuleInput({ thresholdMinutes: 10, severity: 'INFO' })).toThrow();
    expect(ALLOWED_THRESHOLDS).toEqual([300, 600, 900, 1800, 3600]);
  });

  it('returns an explicit disabled default without exposing storage details', () => {
    expect(serializeRule()).toEqual({ id: null, type: 'VEHICLE_OFFLINE', enabled: false, thresholdSeconds: 600, thresholdMinutes: 10, severity: 'WARNING', updatedAt: null });
  });

  it('uses the stopped-alert default without changing the shared threshold catalog', () => {
    expect(serializeRule(undefined, STOP_RULE_TYPE)).toMatchObject({ type: STOP_RULE_TYPE, enabled: false, thresholdSeconds: DEFAULT_STOP_THRESHOLD_SECONDS, thresholdMinutes: 15 });
  });
});
