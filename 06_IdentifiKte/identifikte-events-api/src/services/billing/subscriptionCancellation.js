const db = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');

const cancelSubscription = async (organizationId, adapter) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`subscription-checkout:${organizationId}`]);
    const { rows } = await client.query(`SELECT * FROM subscriptions
      WHERE organization_id=$1 AND status IN ('active','past_due') ORDER BY created_at DESC LIMIT 1 FOR UPDATE`, [organizationId]);
    const subscription = rows[0];
    if (!subscription) throw new AppError('No hay suscripción activa para cancelar', 404);
    if (!subscription.provider_cancelled_at) {
      const agreement = subscription.provider_subscription_id
        ? { id: subscription.provider_subscription_id }
        : await adapter.findSubscriptionByReference(subscription.id);
      if (agreement?.ambiguous) throw new AppError('La cancelación requiere conciliación.', 409, 'SUBSCRIPTION_CANCELLATION_REVIEW');
      if (agreement && !(await adapter.cancelSubscription(agreement.id))) {
        throw new AppError('Mercado Pago no confirmó la cancelación. Reintentá.', 502, 'SUBSCRIPTION_CANCELLATION_FAILED');
      }
      await client.query(`UPDATE subscriptions SET cancel_at_period_end=true,
        provider_cancelled_at=NOW(),updated_at=NOW() WHERE id=$1 AND organization_id=$2`, [subscription.id, organizationId]);
      await client.query(`INSERT INTO subscription_history
        (organization_id,subscription_id,previous_plan_id,change_type,prorated_amount)
        VALUES($1,$2,$3,'cancellation',0)`, [organizationId, subscription.id, subscription.plan_id]);
    }
    await client.query('COMMIT');
    return { ...subscription, cancel_at_period_end: true };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
};

module.exports = { cancelSubscription };
