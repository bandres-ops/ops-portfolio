import { afterAll, describe, expect, it } from 'vitest';
import './setup.js';
const db = require('./testDatabase');
const { runWithGlobalContext } = require('../../src/middleware/tenantContext');
const { createRecordedFeeFixture, readRecordedFees, organizationId } = require('./fixtures/recordedFees');
afterAll(() => db.pool.end());

const withFixture = async (callback) => runWithGlobalContext({ actor: { type: 'worker', name: 'test' }, reason: 'recorded-fee-test' }, async () => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await createRecordedFeeFixture(client);
    await callback(client);
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
});

describe('recorded fee SQL and tenant isolation', () => {
  it('uses historical rates, zero overrides, cents and paid rows only', async () => withFixture(async (client) => {
    const fees = await readRecordedFees(client);
    expect(fees).toMatchObject({ complete: true, rates: [0, 2.25, 3, 5, 8], amount: null });
    expect(fees.totalsByCurrency).toEqual([{ currency: 'ARS', amount: 17.55, unknownCount: 0 }, { currency: 'USD', amount: 5, unknownCount: 0 }]);
  }));
  it('leaves incomplete historical amounts unavailable', async () => withFixture(async (client) => {
    const fees = await readRecordedFees(client, { organizationId });
    expect(fees.complete).toBe(false);
    expect(fees.totalsByCurrency[0]).toMatchObject({ currency: 'ARS', amount: null, unknownCount: 1 });
  }));
  it('uses verified partial fee reversals and ignores another tenant snapshot', async () => withFixture(async (client) => {
    await client.query(`INSERT INTO payment_provider_snapshots VALUES
      (1,$1,'ARS',NOW(),'approved','[]',5,2,'partially_reversed'),
      (2,'00000000-0000-0000-0000-000000000002','ARS',NOW(),'approved','[]',999,0,'confirmed')`, [organizationId]);
    expect((await readRecordedFees(client)).totalsByCurrency[0].amount).toBe(15.55);
  }));
});
