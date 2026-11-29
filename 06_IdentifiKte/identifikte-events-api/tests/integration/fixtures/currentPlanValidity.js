const { resolveLimits } = require('../../../src/services/billing/featureEntitlementService');
const { resolveEventBillingContext, resolveOrganizationBillingContext } = require('../../../src/services/billing/planResolutionService');

// Temporary tables shadow the real catalog only on this connection. No tenant
// records, credentials, invoices or production data are changed by these cases.
const createFixture = async (client) => {
  await client.query(`
    CREATE TEMP TABLE plans (id text PRIMARY KEY, plan_code text, billing_mode text,
      is_legacy boolean DEFAULT false, allows_free_events boolean, limits jsonb);
    CREATE TEMP TABLE organizations (id text PRIMARY KEY, active_plan_id text, plan_overrides jsonb);
    CREATE TEMP TABLE subscriptions (id text PRIMARY KEY, organization_id text, plan_id text,
      status text, current_period_start timestamptz, current_period_end timestamptz,
      created_at timestamptz DEFAULT NOW(), cancel_at_period_end boolean DEFAULT false);
    CREATE TEMP TABLE events_base (id text PRIMARY KEY, organization_id text);
    CREATE TEMP TABLE event_entitlements (event_id text, organization_id text, plan_code text,
      status text, created_at timestamptz DEFAULT NOW());
    INSERT INTO plans VALUES
      ('standard', 'standard', 'transactional', false, false,
        '{"allows_live_map":false,"allows_qr":true,"allows_scanner":true,"staff":5}'),
      ('pro', 'pro', 'subscription', false, true,
        '{"allows_live_map":true,"allows_qr":true,"allows_scanner":true,"staff":20}'),
      ('enterprise', 'enterprise', 'custom', false, true,
        '{"allows_live_map":true,"allows_qr":true,"allows_scanner":true,"staff":100}');
    INSERT INTO organizations VALUES ('org', 'pro', '{}');
    INSERT INTO events_base VALUES ('event', 'org');
  `);
};

const scenarios = [
  { name: 'active flag with an expired period', end: '-1 second', allowed: false },
  { name: 'exact expiry boundary', end: '0 seconds', allowed: false },
  { name: 'current subscription', end: '1 day', allowed: true },
  { name: 'scheduled cancellation still inside paid period', end: '1 day', cancelAtPeriodEnd: true, allowed: true },
  { name: 'cancelled subscription', status: 'cancelled', end: '1 day', allowed: false },
  { name: 'pending payment', status: 'pending_payment', end: '1 day', allowed: false },
  { name: 'future period not started', start: '1 hour', end: '1 day', allowed: false },
  { name: 'missing period end', end: null, allowed: false },
  { name: 'no subscription proof', missing: true, allowed: false },
  { name: 'another tenant cannot grant access', subscriptionOrg: 'other', end: '1 day', allowed: false },
  { name: 'paid event entitlement survives subscription expiry', end: '-1 day', entitlement: true, allowed: true },
  { name: 'another tenant event entitlement cannot grant access', end: '-1 day', entitlement: true, entitlementOrg: 'other', allowed: false },
  { name: 'manually assigned custom contract remains valid', base: 'enterprise', missing: true, allowed: true },
  { name: 'expired subscription-backed custom contract', base: 'enterprise', end: '-1 day', allowed: false },
  { name: 'transactional plan remains available', base: 'standard', missing: true, allowed: false },
];

const runScenario = async (client, scenario) => {
  await client.query('UPDATE organizations SET active_plan_id = $1', [scenario.base || 'pro']);
  if (!scenario.missing) {
    await client.query(`INSERT INTO subscriptions
      (id, organization_id, plan_id, status, current_period_start, current_period_end, created_at) VALUES
      ('sub', $1, $2, $3, NOW() + $4::interval, NOW() + $5::interval, NOW())`,
    [scenario.subscriptionOrg || 'org', scenario.base || 'pro', scenario.status || 'active',
      scenario.start || '-1 day', scenario.end]);
    if (scenario.cancelAtPeriodEnd) await client.query('UPDATE subscriptions SET cancel_at_period_end = true');
  }
  if (scenario.entitlement) {
    await client.query(`INSERT INTO event_entitlements VALUES ('event', $1, 'pro', 'active', NOW())`,
      [scenario.entitlementOrg || 'org']);
  }
  return {
    organization: await resolveLimits('org', null, client),
    event: await resolveLimits('org', 'event', client),
    billing: await resolveEventBillingContext('event', client),
    organizationBilling: await resolveOrganizationBillingContext('org', client),
  };
};

module.exports = { createFixture, scenarios, runScenario };
