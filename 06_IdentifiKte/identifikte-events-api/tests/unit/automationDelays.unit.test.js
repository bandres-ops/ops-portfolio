import { describe, expect, it, vi } from 'vitest';

const { MAX_DELAY_SECONDS, MAX_PLAN_STEPS, resumeAtForDelay, validateDelay } = require('../../src/services/automationDelays');
const { validateRuleDefinition } = require('../../src/services/automationValidation');
const { advanceExecutionStep } = require('../../src/services/automationService');

const action = { id: 'notify', type: 'NOTIFY_COORDINATORS', config: { title: 'Aviso', message: 'Revisar' } };
const actionTwo = { id: 'notify-two', type: 'NOTIFY_COORDINATORS', config: { title: 'Segundo aviso', message: 'Revisar de nuevo' } };

describe('durable automation delays', () => {
  it('normalizes relative delays to bounded seconds', () => {
    expect(validateDelay({ mode: 'RELATIVE', amount: 5, unit: 'MINUTES' })).toMatchObject({ durationSeconds: 300 });
    expect(() => validateDelay({ mode: 'RELATIVE', amount: 31, unit: 'DAYS' })).toThrow(/30 días/);
    expect(() => validateDelay({ mode: 'RELATIVE', amount: 0, unit: 'HOURS' })).toThrow();
    expect(MAX_DELAY_SECONDS).toBe(30 * 24 * 60 * 60);
  });

  it('resolves event offsets against a snapshotted event start', () => {
    const eventStart = new Date('2026-08-27T18:00:00.000Z');
    expect(resumeAtForDelay({ delay: { mode: 'EVENT_TIME_OFFSET', reference: 'EVENT_START', offsetSeconds: -1800 }, eventStart })).toEqual(new Date('2026-08-27T17:30:00.000Z'));
    expect(() => resumeAtForDelay({ delay: { mode: 'EVENT_TIME_OFFSET', reference: 'EVENT_START', offsetSeconds: 0 } })).toThrow(/inicio/);
  });

  it('validates an ordered action-delay-action plan and rejects unknown steps', () => {
    const result = validateRuleDefinition({
      triggerType: 'incident.created', triggerConfig: {}, actions: [action, actionTwo],
      steps: [
        { id: 'first', type: 'ACTION', action },
        { id: 'wait', type: 'DELAY', delay: { mode: 'RELATIVE', amount: 5, unit: 'MINUTES' } },
        { id: 'second', type: 'ACTION', action: actionTwo },
      ],
    });
    expect(result.hasDelays).toBe(true);
    expect(result.executionPlan[1].delay.durationSeconds).toBe(300);
    expect(() => validateRuleDefinition({ triggerType: 'incident.created', triggerConfig: {}, actions: [action], steps: [{ type: 'WAIT', delay: {} }] })).toThrow(/tipo de paso/);
    expect(() => validateRuleDefinition({ triggerType: 'incident.created', triggerConfig: {}, actions: [action], steps: Array.from({ length: MAX_PLAN_STEPS + 1 }, (_, index) => ({ id: `x-${index}`, type: 'ACTION', action })) })).toThrow(/25 pasos/);
  });

  it('persists a WAITING state after a completed action and resumes at the next step', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ id: 'execution-1' }] });
    await advanceExecutionStep({ query }, { id: 'execution-1' }, [
      { id: 'first', type: 'ACTION', action },
      { id: 'wait', type: 'DELAY', delay: { mode: 'RELATIVE', amount: 5, unit: 'MINUTES', durationSeconds: 300 } },
    ], 0, new Date('2026-08-27T18:00:00.000Z'));
    expect(query.mock.calls[0][0]).toContain("status = 'WAITING'");
    expect(query.mock.calls[0][1][0]).toBe('execution-1');
  });
});
