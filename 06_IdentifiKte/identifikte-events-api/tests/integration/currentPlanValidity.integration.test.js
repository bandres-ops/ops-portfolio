import { afterAll, describe, expect, it } from 'vitest';
import './setup.js';
const db = require('./testDatabase');
const { runWithGlobalContext } = require('../../src/middleware/tenantContext');
const { createFixture, scenarios, runScenario } = require('./fixtures/currentPlanValidity');

afterAll(async () => { await db.pool.end(); });

describe('subscription period enforcement', () => {
  it.each(scenarios)('$name', async (scenario) => {
    await runWithGlobalContext({ actor: { type: 'worker', name: 'test' }, reason: 'subscription-validity-test' }, async () => {
      const client = await db.pool.connect();
      try {
        await client.query('BEGIN');
        await createFixture(client);
        const result = await runScenario(client, scenario);
        expect(result.event.allows_live_map).toBe(scenario.allowed);
        expect(result.billing.limits.allows_live_map).toBe(scenario.allowed);
        expect(result.organization.allows_live_map).toBe(scenario.entitlement ? false : scenario.allowed);
        expect(result.organizationBilling.limits.allows_live_map).toBe(scenario.entitlement ? false : scenario.allowed);
        expect(result.event.allows_qr).toBe(true);
        expect(result.event.allows_scanner).toBe(true);
        expect(result.event.staff).toBe(scenario.allowed ? (scenario.base === 'enterprise' ? 100 : 20) : 5);
      } finally {
        await client.query('ROLLBACK');
        client.release();
      }
    });
  });
});
