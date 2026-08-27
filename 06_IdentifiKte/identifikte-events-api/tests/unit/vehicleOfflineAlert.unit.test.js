import { describe, expect, it } from 'vitest';

const { validateRuleInput, serializeRule, ALLOWED_THRESHOLDS } = require('../../src/services/vehicleOfflineAlertService');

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
});
