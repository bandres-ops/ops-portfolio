import { describe, expect, it } from 'vitest';

const { SYSTEM_ALERT_TYPES } = require('../../src/services/systemOperationalAlertRegistry');
const { EMAIL_BACKLOG_MINUTES, EMAIL_BACKLOG_THRESHOLD } = require('../../src/services/systemOperationalAlertService');

describe('system operational alert registry', () => {
  it('exposes only a controlled, actionable V1 source', () => {
    expect(Object.keys(SYSTEM_ALERT_TYPES)).toEqual(['EMAIL_OPERATIONS_DEGRADED']);
    expect(SYSTEM_ALERT_TYPES.EMAIL_OPERATIONS_DEGRADED.severity).toBe('WARNING');
  });

  it('uses a sustained queue threshold instead of mirroring individual errors', () => {
    expect(EMAIL_BACKLOG_MINUTES).toBeGreaterThanOrEqual(5);
    expect(EMAIL_BACKLOG_THRESHOLD).toBeGreaterThanOrEqual(1);
  });
});
