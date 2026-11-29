const db = require('../../config/database');
const Adapter = require('./mercadoPagoAdapter');
const adapter = new Adapter();

const getActiveSubscription = async (organizationId) => {
  const result = await db.query(
    `
      SELECT s.*, p.name as plan_name, p.price as plan_price, p.limits as plan_limits
      FROM subscriptions s
      JOIN plans p ON s.plan_id = p.id
      WHERE s.organization_id = $1 AND s.status = 'active'
      ORDER BY s.created_at DESC LIMIT 1
    `,
    [organizationId]
  );
  return result.rows[0] || null;
};


// Preserve the existing full-price policy and public service facade.
const calculateProration = (_oldPrice, newPrice, _start, _end) => Number(newPrice);
const changePlan = (organizationId, planId) => require('./subscriptionCheckoutService').changePlan(organizationId, planId, adapter);
const cancelSubscription = (organizationId) => require('./subscriptionCancellation').cancelSubscription(organizationId, adapter);

module.exports = { getActiveSubscription, calculateProration, changePlan, cancelSubscription };
