require('dotenv').config();
const db = require('../src/config/database');
const subscriptionService = require('../src/services/billing/subscriptionService');

const main = async () => {
  try {
    const orgId = '00000000-0000-0000-0000-000000000001';
    const sub = await subscriptionService.getActiveSubscription(orgId);
    console.log('Subscription:', sub);
  } catch (err) {
    console.error('Error:', err);
  } finally {
    await db.pool.end();
  }
};

main();
