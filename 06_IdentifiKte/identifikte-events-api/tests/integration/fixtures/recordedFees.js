const { getRecordedFees } = require('../../../src/repositories/registrationFeeRepository');
const { buildRecordedFees } = require('../../../src/services/finance/recordedFees');
const organizationId = '00000000-0000-0000-0000-000000000001';
const eventId = '00000000-0000-0000-0000-000000000011';

const createRecordedFeeFixture = async (client) => {
  await client.query(`
    CREATE TEMP TABLE plans (id text PRIMARY KEY, plan_code text, billing_mode text, is_legacy boolean DEFAULT false, limits jsonb);
    CREATE TEMP TABLE organizations (id uuid PRIMARY KEY, active_plan_id text, name text, plan_overrides jsonb DEFAULT '{}', deleted_at timestamptz);
    CREATE TEMP TABLE subscriptions (id text, organization_id uuid, plan_id text, status text, current_period_start timestamptz, current_period_end timestamptz, created_at timestamptz DEFAULT NOW());
    CREATE TEMP TABLE event_entitlements (event_id uuid, organization_id uuid, plan_code text, status text, created_at timestamptz DEFAULT NOW());
    CREATE TEMP TABLE events (id uuid, organization_id uuid, registration_form_schema jsonb DEFAULT '{}');
    CREATE TEMP TABLE registrations (id int, event_id uuid, organization_id uuid,
      currency text DEFAULT 'ARS', payment_status text DEFAULT 'paid', deleted_at timestamptz,
      base_amount numeric, buyer_total numeric, identifikte_fee_amount numeric,
      identifikte_fee_percent numeric, additional_data jsonb DEFAULT '{}', ticket_price numeric,
      paid_at timestamptz DEFAULT NOW(), created_at timestamptz DEFAULT NOW(), registration_source text,
      payment_method text, payment_provider text, provider_payment_id text, provider_preference_id text);
    CREATE TEMP TABLE payment_provider_snapshots (registration_id int, organization_id uuid, currency text,
      checked_at timestamptz DEFAULT NOW(), provider_status text, discrepancies jsonb,
      marketplace_fee_confirmed numeric, marketplace_fee_reversed numeric, marketplace_fee_status text);
    INSERT INTO plans VALUES ('standard','standard','transactional',false,'{"marketplace_fee_percent":8}'), ('pro','pro','subscription',false,'{"marketplace_fee_percent":5}');
    INSERT INTO organizations (id,active_plan_id,name) VALUES
      ('${organizationId}','pro','Organization A'),('00000000-0000-0000-0000-000000000002','standard','Other Organization');
    INSERT INTO subscriptions VALUES ('sub','${organizationId}','pro','active',NOW()-INTERVAL '1 day',NOW()+INTERVAL '1 month',NOW());
    INSERT INTO events (id,organization_id) VALUES
      ('${eventId}','${organizationId}'),
      ('00000000-0000-0000-0000-000000000012','${organizationId}'),
      ('00000000-0000-0000-0000-000000000013','00000000-0000-0000-0000-000000000002');
  `);
  const cases = [
    { base: 100, buyer: 105, amount: 5, rate: 5 },
    { base: 100, buyer: 108, amount: 8, rate: 8 },
    { base: 100, buyer: 102.25, amount: 2.25, rate: 5, applied: 2.25 },
    { base: 100, buyer: 100, amount: 0, rate: 0, applied: 0, captured: true },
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
    { base: 200, buyer: 200, amount: 0, rate: 0 },
  ];
  for (const [index, item] of cases.entries()) {
    await client.query(`INSERT INTO registrations
      (id,event_id,organization_id,currency,payment_status,deleted_at,base_amount,buyer_total,identifikte_fee_amount,identifikte_fee_percent,additional_data)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)`,
    [index + 1, item.event || eventId, item.org || organizationId, item.currency || 'ARS', item.status || 'paid',
      item.deleted ? new Date() : null, item.base ?? null, item.buyer ?? null, item.amount ?? null,
      item.rate ?? null, JSON.stringify({ ticket_pricing_snapshot: { applied_fee_percent: item.applied },
        ...(item.captured ? { organization_commission_snapshot: { fee_percent: 0, amount: 0 } } : {}) })]);
  }
};

const readRecordedFees = async (client, scope = { eventId, organizationId }) =>
  buildRecordedFees(await getRecordedFees(scope, client));

module.exports = { createRecordedFeeFixture, readRecordedFees, organizationId, eventId };
