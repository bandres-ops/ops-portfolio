const { createFixture } = require('./currentPlanValidity');
const { extendSubscription } = require('../../../src/repositories/saasPaymentRepository');
const { resolveLimits } = require('../../../src/services/billing/featureEntitlementService');

const checkRenewalPeriod = async (client, status, end) => {
  await createFixture(client);
  await client.query(`ALTER TABLE subscriptions ADD COLUMN updated_at timestamptz;
    CREATE TEMP TABLE subscription_history (organization_id text, subscription_id text, change_type text);
    UPDATE organizations SET active_plan_id='standard';`);
  await client.query(`INSERT INTO subscriptions
    (id,organization_id,plan_id,status,current_period_start,current_period_end)
    VALUES ('renew','org','pro',$1,NOW()-INTERVAL '120 days',NOW()+$2::interval)`, [status, end]);
  await extendSubscription(client, { id: 'renew', organization_id: 'org', plan_id: 'pro', interval_count: 1, interval_type: 'months' });
  const result = await client.query(`SELECT status,
    current_period_start <= NOW() AS started,
    current_period_end = NOW()+INTERVAL '1 month' AS starts_from_now,
    current_period_end = NOW()+INTERVAL '10 days'+INTERVAL '1 month' AS preserves_paid_time
    FROM subscriptions WHERE id='renew'`);
  return { ...result.rows[0], limits: await resolveLimits('org', null, client) };
};
module.exports = { checkRenewalPeriod };
