import { describe, expect, it, vi } from 'vitest';

const { TRIGGERS, ACTIONS, STATUS } = require('../../src/services/automationRegistry');
const { validateRuleDefinition } = require('../../src/services/automationValidation');
const { scheduleExecution, claimExecutions, failExecution } = require('../../src/services/automationService');

describe('automations foundation', () => {
  it('keeps the catalog explicit and does not expose arbitrary actions', () => {
    expect(TRIGGERS.EVENT_STARTS_IN.status).toBe(STATUS.ACTIVE);
    expect(ACTIONS.SEND_EMAIL.status).toBe(STATUS.ACTIVE);
    expect(TRIGGERS.EVENT_STARTS_IN.supportedActions).not.toContain('CUSTOM_WEBHOOK');
    expect(() => validateRuleDefinition({
      triggerType: 'EVENT_STARTS_IN',
      triggerConfig: { hours_before: 24 },
      actionType: 'CUSTOM_WEBHOOK',
      actionConfig: {},
    })).toThrowError('Acción no soportada para este trigger');
  });

  it('rejects unsafe trigger configuration before persistence', () => {
    expect(() => validateRuleDefinition({
      triggerType: 'EVENT_STARTS_IN', triggerConfig: { hours_before: 2 }, actionType: 'SEND_EMAIL', actionConfig: {},
    })).toThrowError('hours_before no tiene un valor permitido');
  });

  it('uses a unique idempotency key when scheduling an execution', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'execution-1', automation_rule_id: 'rule-1', status: 'PENDING' }] });
    const result = await scheduleExecution({
      organizationId: 'org-1', eventId: 'event-1', ruleId: 'rule-1',
      triggerType: 'EVENT_STARTS_IN', triggerReference: 'event-1:start:24h',
      idempotencyKey: 'rule-1:event-1:start:24h', client: { query },
    });
    expect(result.id).toBe('execution-1');
    expect(query.mock.calls[0][0]).toContain('ON CONFLICT (automation_rule_id, idempotency_key) DO NOTHING');
  });

  it('claims jobs atomically with SKIP LOCKED and central retry state', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    await claimExecutions({ client: { query }, workerId: 'worker-a', limit: 5 });
    expect(query.mock.calls[0][0]).toContain('FOR UPDATE SKIP LOCKED');

    await failExecution({ query }, { id: 'execution-1', attempt: 1 }, Object.assign(new Error('temporary'), { code: 'TIMEOUT' }), true);
    expect(query.mock.calls[1][1][1]).toBe('RETRYING');
  });
});
