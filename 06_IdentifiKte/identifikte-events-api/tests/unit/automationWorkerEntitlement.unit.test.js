import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const { processExecution } = require('../../src/workers/automationWorker');

const execution = (overrides = {}) => ({
  id: 'execution-1',
  automation_rule_id: 'rule-1',
  organization_id: 'org-1',
  event_id: 'event-1',
  trigger_type: 'incident.created',
  action_type: 'SEND_EMAIL',
  action_config_snapshot: {},
  condition_tree_snapshot: { type: 'group', operator: 'AND', children: [] },
  execution_plan_snapshot: null,
  current_step: 0,
  locked_by: 'worker-1',
  ...overrides,
});

const run = async ({ limits, job = execution(), actionResult = { status: 'queued' } }) => {
  const query = vi.fn(async (text) => {
    if (text.includes('SELECT r.enabled')) return { rows: [{ enabled: true, deleted_at: null, scope: 'EVENT', event_status: 'active', organization_status: 'active' }] };
    if (text.includes('SELECT base_plan.limits')) return { rows: [{ base_limits: limits, subscription_limits: null, event_limits: null, organization_overrides: {} }] };
    return { rows: [{ id: job.id }] };
  });
  vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_organizationId, callback) => callback({ query }));
  const actionExecutor = vi.fn(async (_execution, options = {}) => {
    if (options.beforeAction && !(await options.beforeAction())) return { status: 'skipped', code: 'ENTITLEMENT_LOST', reason: 'La automatización ya no está habilitada para esta organización.' };
    return actionResult;
  });
  const result = await processExecution(job, actionExecutor);
  return { result, actionExecutor, query };
};

describe('automation worker execution-time entitlement revalidation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('does not execute a queued automation after AUTOMATIONS is lost', async () => {
    const { result, actionExecutor, query } = await run({ limits: { allows_automations: false } });

    expect(result).toEqual({ status: 'skipped' });
    expect(actionExecutor).not.toHaveBeenCalled();
    expect(query.mock.calls.some(([text, params]) => text.includes("status = 'SKIPPED'") && params.includes('ENTITLEMENT_LOST'))).toBe(true);
  });

  it('revalidates advanced automation requirements after Enterprise to Pro downgrade', async () => {
    const { result, actionExecutor } = await run({
      limits: { allows_automations: true, allows_advanced_automations: false, allows_live_operations: true },
      job: execution({ execution_plan_snapshot: [{ id: 'delay-1', type: 'DELAY', delay: {} }, { id: 'action-1', type: 'ACTION', action: { id: 'action-1', type: 'SEND_EMAIL', config: {} } }] }),
    });

    expect(result).toEqual({ status: 'skipped' });
    expect(actionExecutor).not.toHaveBeenCalled();
  });

  it('revalidates action and trigger features, including Vehicle Tracking', async () => {
    const { result, actionExecutor } = await run({
      limits: { allows_automations: true, allows_gps_tracking: true, allows_vehicle_tracking: false, allows_live_operations: true },
      job: execution({ trigger_type: 'vehicle.offline' }),
    });

    expect(result).toEqual({ status: 'skipped' });
    expect(actionExecutor).not.toHaveBeenCalled();
  });

  it('checks again immediately before a side effect and preserves retry-safe execution', async () => {
    let entitlementChecks = 0;
    const query = vi.fn(async (text) => {
      if (text.includes('SELECT r.enabled')) return { rows: [{ enabled: true, deleted_at: null, scope: 'EVENT', event_status: 'active', organization_status: 'active' }] };
      if (text.includes('SELECT base_plan.limits')) {
        entitlementChecks += 1;
        return { rows: [{ base_limits: { allows_automations: entitlementChecks === 1, allows_live_operations: true }, subscription_limits: null, event_limits: null, organization_overrides: {} }] };
      }
      return { rows: [{ id: 'execution-1' }] };
    });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_organizationId, callback) => callback({ query }));
    const actionExecutor = vi.fn(async (_execution, options) => ({
      status: (await options.beforeAction()) ? 'queued' : 'skipped',
      code: 'ENTITLEMENT_LOST',
      reason: 'La automatización ya no está habilitada para esta organización.',
    }));

    const result = await processExecution(execution(), actionExecutor);

    expect(result).toEqual({ status: 'skipped' });
    expect(actionExecutor).toHaveBeenCalledTimes(1);
    expect(entitlementChecks).toBe(3);
  });

  it('does not replay terminal skipped executions after re-upgrade', () => {
    const serviceSource = require('node:fs').readFileSync(require('node:path').resolve(process.cwd(), 'src/services/automationService.js'), 'utf8');
    expect(serviceSource).toContain("status IN ('PENDING', 'RETRYING')");
    expect(serviceSource).not.toContain("status IN ('PENDING', 'RETRYING', 'SKIPPED')");
  });
});
