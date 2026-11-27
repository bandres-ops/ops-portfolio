const { getRecordedFees } = require('../../../src/repositories/registrationFeeRepository');
const { buildRecordedFees } = require('../../../src/services/finance/recordedFees');
const organizationId = '00000000-0000-0000-0000-000000000001';
const eventId = '00000000-0000-0000-0000-000000000011';

const createRecordedFeeFixture = async (client) => {
  await client.query(`
    CREATE TEMP TABLE events (id uuid, organization_id uuid);
    CREATE TEMP TABLE registrations (id int, event_id uuid, organization_id uuid,
      currency text DEFAULT 'ARS', payment_status text DEFAULT 'paid', deleted_at timestamptz,
      base_amount numeric, buyer_total numeric, identifikte_fee_amount numeric,
      identifikte_fee_percent numeric, additional_data jsonb DEFAULT '{}');
    CREATE TEMP TABLE payment_provider_snapshots (registration_id int, organization_id uuid, currency text,
      checked_at timestamptz DEFAULT NOW(), provider_status text, discrepancies jsonb,
      marketplace_fee_confirmed numeric, marketplace_fee_reversed numeric, marketplace_fee_status text);
    INSERT INTO events VALUES
      ('${eventId}','${organizationId}'),
      ('00000000-0000-0000-0000-000000000012','${organizationId}'),
      ('00000000-0000-0000-0000-000000000013','00000000-0000-0000-0000-000000000002');
  `);
  const cases = [
    { base: 100, buyer: 105, amount: 5, rate: 5 },
    { base: 100, buyer: 108, amount: 8, rate: 8 },
    { base: 100, buyer: 102.25, amount: 2.25, rate: 5, applied: 2.25 },
    { base: 100, buyer: 100, amount: 0, rate: 5, applied: 0 },
    { base: 10, buyer: 10.3, rate: 3, status: 'manual_approved' },
    { base: 100, buyer: 105, amount: 5, rate: 5, currency: 'USD' },
    { unknown: true, event: '00000000-0000-0000-0000-000000000012' },
    { amount: 900, rate: 5, status: 'refunded' },
    { amount: 900, rate: 5, status: 'cancelled' },
    { amount: 900, rate: 5, status: 'pending' },
    { amount: 900, rate: 5, deleted: true },
    { amount: 900, rate: 5, event: '00000000-0000-0000-0000-000000000013', org: '00000000-0000-0000-0000-000000000002' },
    { base: 20, rate: 5 },
    { amount: 1, rate: 5, applied: 'invalid' },
  ];
  for (const [index, item] of cases.entries()) {
    await client.query(`INSERT INTO registrations
      (id,event_id,organization_id,currency,payment_status,deleted_at,base_amount,buyer_total,identifikte_fee_amount,identifikte_fee_percent,additional_data)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)`,
    [index + 1, item.event || eventId, item.org || organizationId, item.currency || 'ARS', item.status || 'paid',
      item.deleted ? new Date() : null, item.base ?? null, item.buyer ?? null, item.amount ?? null,
      item.rate ?? null, JSON.stringify({ ticket_pricing_snapshot: { applied_fee_percent: item.applied } })]);
  }
};

const readRecordedFees = async (client, scope = { eventId, organizationId }) =>
  buildRecordedFees(await getRecordedFees(scope, client));

module.exports = { createRecordedFeeFixture, readRecordedFees, organizationId, eventId };
