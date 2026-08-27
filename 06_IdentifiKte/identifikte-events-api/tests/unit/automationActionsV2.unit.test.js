import { describe, expect, it } from 'vitest';

const { ACTIONS, TRIGGERS, STATUS } = require('../../src/services/automationRegistry');
const { validateRuleDefinition } = require('../../src/services/automationValidation');

describe('Automations V2 operational actions', () => {
  it('exposes the controlled action catalog as active', () => {
    expect(ACTIONS.NOTIFY_COORDINATORS.status).toBe(STATUS.ACTIVE);
    expect(ACTIONS.CREATE_INCIDENT.status).toBe(STATUS.ACTIVE);
    expect(ACTIONS.CREATE_INTERNAL_NOTIFICATION.status).toBe(STATUS.ACTIVE);
  });

  it('validates ordered actions and their configuration', () => {
    const result = validateRuleDefinition({
      triggerType: 'incident.resolved', triggerConfig: {},
      actions: [
        { id: 'alert', type: 'CREATE_INTERNAL_ALERT', config: { severity: 'WARNING', title: 'Revisar', message: 'Incidente resuelto' } },
        { id: 'coord', type: 'NOTIFY_COORDINATORS', config: { title: 'Aviso', message: 'Revisar operación' } },
      ],
    });
    expect(result.actions).toHaveLength(2);
    expect(result.actionConfig.actions[1].type).toBe('NOTIFY_COORDINATORS');
  });

  it('rejects unsupported action configuration and direct incident recursion', () => {
    expect(() => validateRuleDefinition({ triggerType: 'incident.resolved', triggerConfig: {}, actions: [{ type: 'NOTIFY_COORDINATORS', config: { title: 'x', message: 'y', recipient: 'arbitrary' } }] })).toThrow(/campos no permitidos/);
    expect(() => validateRuleDefinition({ triggerType: 'incident.created', triggerConfig: {}, actions: [{ type: 'CREATE_INCIDENT', config: { type: 'OTHER', severity: 'LOW', title: 'loop' } }] })).toThrow(/no puede crear/);
  });

  it('keeps legacy single-action rules compatible', () => {
    const result = validateRuleDefinition({ triggerType: 'CAPACITY_THRESHOLD_REACHED', triggerConfig: { percentage: 90 }, actionType: 'CREATE_INTERNAL_ALERT', actionConfig: {} });
    expect(result.action.code).toBe('CREATE_INTERNAL_ALERT');
    expect(result.actions).toEqual([{ id: 'action-0', type: 'CREATE_INTERNAL_ALERT', config: {} }]);
  });

  it('keeps organization scope capability in the canonical trigger registry', () => {
    expect(TRIGGERS.CAPACITY_THRESHOLD_REACHED.supportsOrganizationScope).toBe(true);
    expect(TRIGGERS.INCIDENT_CREATED.supportsOrganizationScope).toBe(true);
    expect(TRIGGERS.EVENT_STARTS_IN.supportsOrganizationScope).toBe(true);
  });
});
