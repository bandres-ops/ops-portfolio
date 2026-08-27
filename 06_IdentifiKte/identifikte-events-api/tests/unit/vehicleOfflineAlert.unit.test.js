import { describe, expect, it } from 'vitest';

const { validateRuleInput, serializeRule, ALLOWED_THRESHOLDS, STOP_RULE_TYPE, CHECKPOINT_RULE_TYPE, DESTINATION_RULE_TYPE, DEFAULT_STOP_THRESHOLD_SECONDS, RULE_TYPES } = require('../../src/services/vehicleOfflineAlertService');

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

  it('supports checkpoint and destination rules as point-event alerts', () => {
    expect(RULE_TYPES).toContain(CHECKPOINT_RULE_TYPE);
    expect(RULE_TYPES).toContain(DESTINATION_RULE_TYPE);
    expect(validateRuleInput({ enabled: true, severity: 'info' }, CHECKPOINT_RULE_TYPE)).toEqual({ enabled: true, thresholdSeconds: 0, severity: 'INFO' });
    expect(validateRuleInput({ enabled: false, severity: 'warning' }, DESTINATION_RULE_TYPE)).toEqual({ enabled: false, thresholdSeconds: 0, severity: 'WARNING' });
    expect(() => validateRuleInput({ enabled: true, severity: 'invalid' }, CHECKPOINT_RULE_TYPE)).toThrow();
    expect(serializeRule(undefined, DESTINATION_RULE_TYPE)).toMatchObject({ type: DESTINATION_RULE_TYPE, thresholdSeconds: 0, thresholdMinutes: 0, severity: 'INFO' });
  });
});
