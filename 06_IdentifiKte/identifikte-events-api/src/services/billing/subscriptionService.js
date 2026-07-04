const db = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');
const { generateInvoice, processPayment } = require('./billingService');
const MercadoPagoBillingAdapter = require('./mercadoPagoAdapter');
const mpAdapter = new MercadoPagoBillingAdapter();

/**
 * Get current active subscription for an organization.
 */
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

/**
 * Calculate prorated difference between two plans.
 * Exact mathematical approach:
 * (Days remaining / Total days in period) * (New Plan Price - Old Plan Price)
 * If upgrading mid-month, this calculates the extra cost.
 * If downgrading, it could return a negative value (credit).
 */
const calculateProration = (currentPlanPrice, newPlanPrice, currentPeriodStart, currentPeriodEnd) => {
  const now = new Date();
  const start = new Date(currentPeriodStart);
  const end = new Date(currentPeriodEnd);

  // If the period already ended or we haven't started (edge case), just return the new price
  if (now > end || now < start) {
    return Number(newPlanPrice);
  }

  const totalPeriodMs = end.getTime() - start.getTime();
  const remainingMs = end.getTime() - now.getTime();
  
  const remainingRatio = remainingMs / totalPeriodMs;

  const currentPlanRemainingValue = Number(currentPlanPrice) * remainingRatio;
  const newPlanRemainingCost = Number(newPlanPrice) * remainingRatio;

  const proratedDifference = newPlanRemainingCost - currentPlanRemainingValue;
  
  // Format to 2 decimals
  return Number(proratedDifference.toFixed(2));
};

/**
 * Changes the plan for an organization, calculating prorating and emitting invoice if needed.
 */
const changePlan = async (organizationId, newPlanId) => {
  const client = await db.pool.connect();

  try {
    await client.query('BEGIN');

    // 1. Get current subscription
    const currentSubResult = await client.query(
      `
        SELECT s.*, p.price as current_price
        FROM subscriptions s
        JOIN plans p ON s.plan_id = p.id
        WHERE s.organization_id = $1 AND s.status = 'active'
        ORDER BY s.created_at DESC LIMIT 1
        FOR UPDATE
      `,
      [organizationId]
    );
    const currentSub = currentSubResult.rows[0];

    // 2. Get the new plan
    const newPlanResult = await client.query(`SELECT * FROM plans WHERE id = $1`, [newPlanId]);
    if (newPlanResult.rows.length === 0) {
      throw new AppError('Plan no encontrado', 404);
    }
    const newPlan = newPlanResult.rows[0];

    let proratedAmount = Number(newPlan.price);
    let invoiceDescription = `Suscripción a Plan ${newPlan.name}`;

    if (currentSub) {
      if (currentSub.plan_id === newPlanId) {
        throw new AppError('La organización ya se encuentra en este plan', 400);
      }

      proratedAmount = calculateProration(
        currentSub.current_price,
        newPlan.price,
        currentSub.current_period_start,
        currentSub.current_period_end
      );

      const changeType = Number(newPlan.price) > Number(currentSub.current_price) ? 'upgrade' : 'downgrade';
      invoiceDescription = `${changeType === 'upgrade' ? 'Upgrade' : 'Downgrade'} a Plan ${newPlan.name} (Prorrateo)`;

      // Update subscription history
      await client.query(
        `
          INSERT INTO subscription_history (
            organization_id, subscription_id, previous_plan_id, new_plan_id, change_type, prorated_amount
          )
          VALUES ($1, $2, $3, $4, $5, $6)
        `,
        [organizationId, currentSub.id, currentSub.plan_id, newPlanId, changeType, proratedAmount]
      );

      // Update the active subscription
      await client.query(
        `UPDATE subscriptions SET plan_id = $1, updated_at = NOW() WHERE id = $2`,
        [newPlanId, currentSub.id]
      );
    } else {
      // Create new subscription if none exists
      const newSubResult = await client.query(
        `
          INSERT INTO subscriptions (organization_id, plan_id, status, current_period_start, current_period_end)
          VALUES ($1, $2, 'active', NOW(), NOW() + ($3 || ' ' || $4)::interval)
          RETURNING *
        `,
        [organizationId, newPlanId, newPlan.interval_count || 1, newPlan.interval_type || 'months']
      );

      await client.query(
        `
          INSERT INTO subscription_history (
            organization_id, subscription_id, new_plan_id, change_type, prorated_amount
          )
          VALUES ($1, $2, $3, 'upgrade', $4)
        `,
        [organizationId, newSubResult.rows[0].id, newPlanId, proratedAmount]
      );
    }

    // Always keep organization cache in sync
    await client.query(`UPDATE organizations SET active_plan_id = $1 WHERE id = $2`, [newPlanId, organizationId]);

    // Emit invoice if the prorated amount is positive
    let generatedInvoice = null;
    let oneOffCheckoutUrl = null;
    let subscriptionCheckoutUrl = null;

    if (!currentSub && Number(newPlan.price) > 0) {
      // Find the active subscription again since newSubResult is scoped
      const activeSubQuery = await client.query(`SELECT id FROM subscriptions WHERE organization_id = $1 AND status = 'active'`, [organizationId]);
      // It's a brand new subscription and not a free plan
      const checkoutRes = await mpAdapter.createSubscriptionCheckout({ id: activeSubQuery.rows[0].id }, newPlan);
      subscriptionCheckoutUrl = checkoutRes.checkoutUrl;
      
      // Save provider_subscription_id mapping in metadata or similar, but we use external_reference in MP
    } else if (currentSub && Number(newPlan.price) > 0) {
      // It's a plan change. We'd typically update the MP Preapproval here.
      // MP doesn't easily let you change the price safely without the user re-approving in some cases,
      // but assuming we can update or just charge the proration.
      
      if (proratedAmount > 0) {
        generatedInvoice = await generateInvoice({
          organizationId,
          subscriptionId: currentSub.id,
          amount: proratedAmount,
          description: invoiceDescription,
          periodStart: currentSub.current_period_start,
          periodEnd: currentSub.current_period_end,
          client, // Pass the transaction client
        });

        const oneOffRes = await mpAdapter.createOneOffCheckout(generatedInvoice, invoiceDescription);
        oneOffCheckoutUrl = oneOffRes.checkoutUrl;
      }
    }

    await client.query('COMMIT');
    
    return {
      success: true,
      proratedAmount,
      invoice: generatedInvoice,
      checkoutUrl: subscriptionCheckoutUrl || oneOffCheckoutUrl || null
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

/**
 * Cancel a subscription at the end of the period
 */
const cancelSubscription = async (organizationId) => {
  const result = await db.query(
    `
      UPDATE subscriptions 
      SET cancel_at_period_end = true, updated_at = NOW()
      WHERE organization_id = $1 AND status = 'active'
      RETURNING *
    `,
    [organizationId]
  );

  if (result.rows.length === 0) {
    throw new AppError('No hay suscripción activa para cancelar', 404);
  }

  // Record cancellation intent
  await db.query(
    `
      INSERT INTO subscription_history (
        organization_id, subscription_id, previous_plan_id, change_type, prorated_amount
      )
      VALUES ($1, $2, $3, 'cancellation', 0.00)
    `,
    [organizationId, result.rows[0].id, result.rows[0].plan_id]
  );

  // We'd ideally fetch the providerSubscriptionId from a mapping table or metadata,
  // but for now the webhook logic relies on external_reference matching our subscription id.
  // Assuming we added provider_subscription_id to subscriptions or query it.
  // Actually, we don't have provider_subscription_id stored right now, but MP Preapproval
  // can be queried by external_reference if needed, or we just rely on MP handling it 
  // if they cancel via MP interface, or we skip API call if we don't have the ID.

  return result.rows[0];
};

module.exports = {
  getActiveSubscription,
  calculateProration,
  changePlan,
  cancelSubscription,
};
