import { afterAll, describe, expect, it } from 'vitest';
import './setup.js';
const db = require('./testDatabase');
const { runWithGlobalContext } = require('../../src/middleware/tenantContext');
const { checkRenewalPeriod } = require('./fixtures/subscriptionRenewal');
afterAll(() => db.pool.end());

describe('approved subscription payment periods', () => {
  it.each([
    ['active', '-90 days', true],
    ['pending_payment', '1 month', true],
    ['active', '10 days', false],
  ])('renews %s ending in %s', async (status, end, startsFromNow) => {
    await runWithGlobalContext({ actor: { type: 'worker', name: 'test' }, reason: 'renewal-period-test' }, async () => {
      const client = await db.pool.connect();
      try {
        await client.query('BEGIN');
        const result = await checkRenewalPeriod(client, status, end);
        expect(result).toMatchObject({ status: 'active', started: true, starts_from_now: startsFromNow, preserves_paid_time: !startsFromNow });
        expect(result.limits.allows_live_map).toBe(true);
      } finally {
        await client.query('ROLLBACK');
        client.release();
      }
    });
  });
});
