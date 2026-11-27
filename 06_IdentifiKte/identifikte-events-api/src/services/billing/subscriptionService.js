const db = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');
const { generateInvoice, getOrganizationPayerEmail } = require('./billingService');
const MercadoPagoBillingAdapter = require('./mercadoPagoAdapter');
const mpAdapter = new MercadoPagoBillingAdapter();
const { reuseSubscriptionCheckout } = require('./subscriptionRenewal');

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
  // Prorating disabled per user request.
  // Any plan change now requires paying the full price of the new plan immediately.
  return Number(newPlanPrice);
};

/**
 * Changes the plan for an organization, calculating prorating and emitting invoice if needed.
 */
const changePlan = async (organizationId, newPlanId) => {
  const client = await db.pool.connect();
  let transactionCommitted = false;

  try {
    await client.query('BEGIN');
    // Serialize even when no subscription row exists yet. A pending row is
    // committed before contacting the provider and protects uncertain retries.
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`subscription-checkout:${organizationId}`]);

    // 1. Get current subscription
    const currentSubResult = await client.query(
      `
        SELECT s.*, p.price as current_price,
          (s.current_period_end <= NOW()) AS period_has_expired
        FROM subscriptions s
        JOIN plans p ON s.plan_id = p.id
        WHERE s.organization_id = $1 AND s.status = 'active'
        ORDER BY s.created_at DESC LIMIT 1
        FOR UPDATE OF s
      `,
      [organizationId]
    );
    let currentSub = currentSubResult.rows[0];

    // 2. Get the new plan
    const newPlanResult = await client.query(
      `SELECT * FROM plans
       WHERE id = $1
         AND COALESCE(is_legacy, FALSE) = FALSE
         AND plan_code IN ('standard', 'pro', 'enterprise')`,
      [newPlanId]
    );
    if (newPlanResult.rows.length === 0) {
      throw new AppError('Plan no encontrado', 404);
    }
    const newPlan = newPlanResult.rows[0];

    if (currentSub?.plan_id === newPlanId && currentSub.period_has_expired === true) {
      const reused = await reuseSubscriptionCheckout(currentSub, newPlan, mpAdapter);
      if (reused) {
        await client.query('COMMIT');
        transactionCommitted = true;
        return reused;
      }
      currentSub = null;
    }

    if (!currentSub && Number(newPlan.price) > 0) {
      const pendingResult = await client.query(
        `SELECT * FROM subscriptions WHERE organization_id = $1 AND status = 'pending_payment'
         ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
        [organizationId]
      );
      const pendingSubscription = pendingResult.rows[0];
      if (pendingSubscription?.plan_id === newPlanId && pendingSubscription.provider_checkout_url) {
        await client.query('COMMIT');
        return { success: true, proratedAmount: Number(newPlan.price), invoice: null, checkoutUrl: pendingSubscription.provider_checkout_url, reusedPendingSubscription: true };
      }
      if (pendingSubscription) {
        // The provider request may have succeeded even if our response was lost.
        // Keep this pending row for reconciliation instead of creating a second preapproval.
        throw new AppError('La suscripción está pendiente de verificación. Reintentá más tarde o contactá soporte.', 409, 'SUBSCRIPTION_CHECKOUT_PENDING_REVIEW');
      }
    }

    let proratedAmount = Number(newPlan.price);
    let invoiceDescription = `Suscripción a Plan ${newPlan.name}`;

    let newSubscriptionRow = null;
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

      // Update the active subscription only if it's free
      if (proratedAmount === 0) {
        await client.query(
          `UPDATE subscriptions SET plan_id = $1, updated_at = NOW() WHERE id = $2`,
          [newPlanId, currentSub.id]
        );
      }
    } else {
      // Create new subscription if none exists
      const newSubResult = await client.query(
        `
          INSERT INTO subscriptions (organization_id, plan_id, status, current_period_start, current_period_end)
          VALUES ($1, $2, $5, NOW(), NOW() + ($3 || ' ' || $4)::interval)
          RETURNING *
        `,
        [organizationId, newPlanId, newPlan.interval_count || 1, newPlan.interval_type || 'months', proratedAmount > 0 ? 'pending_payment' : 'active']
      );
      newSubscriptionRow = newSubResult.rows[0];

      await client.query(
        `
          INSERT INTO subscription_history (
            organization_id, subscription_id, new_plan_id, change_type, prorated_amount
          )
          VALUES ($1, $2, $3, 'upgrade', $4)
        `,
        [organizationId, newSubscriptionRow.id, newPlanId, proratedAmount]
      );
    }

    // Always keep organization cache in sync if it's a free change
    if (proratedAmount === 0) {
      await client.query(`UPDATE organizations SET active_plan_id = $1 WHERE id = $2`, [newPlanId, organizationId]);
    }

    // Emit invoice if the prorated amount is positive
    let generatedInvoice = null;
    let oneOffCheckoutUrl = null;
    let subscriptionCheckoutUrl = null;

    if (!currentSub && Number(newPlan.price) > 0) {
      // It's a brand new subscription and not a free plan
      // Commit the durable pending_payment row before calling Mercado Pago.
      // If the provider accepts the request but the response is lost, retries
      // can find this row and must not create a second preapproval blindly.
      await client.query('COMMIT');
      transactionCommitted = true;
      const checkoutRes = await mpAdapter.createSubscriptionCheckout(
        { id: newSubscriptionRow.id, payer_email: await getOrganizationPayerEmail(organizationId, client) },
        newPlan,
      );
      subscriptionCheckoutUrl = checkoutRes.checkoutUrl;
      await db.query(
        `UPDATE subscriptions SET provider_subscription_id = $1, provider_checkout_url = $2, updated_at = NOW() WHERE id = $3`,
        [checkoutRes.providerSubscriptionId || null, checkoutRes.checkoutUrl || null, newSubscriptionRow.id]
      );
    } else if (currentSub && Number(newPlan.price) > 0) {
      // It's a plan change. We'd typically update the MP Preapproval here.
      // MP doesn't easily let you change the price safely without the user re-approving in some cases,
      // but assuming we can update or just charge the proration.
      
      if (proratedAmount > 0) {
        generatedInvoice = await generateInvoice({
          organizationId,
          subscriptionId: currentSub.id,
          amount: proratedAmount,
          currency: 'ARS', // Mercado Pago SaaS checkout currently submits plan charges in ARS.
          description: invoiceDescription,
          periodStart: currentSub.current_period_start,
          periodEnd: currentSub.current_period_end,
          client, // Pass the transaction client
        });

        const oneOffRes = await mpAdapter.createOneOffCheckout(generatedInvoice, invoiceDescription);
        oneOffCheckoutUrl = oneOffRes.checkoutUrl;
      }
    }

    if (!transactionCommitted) await client.query('COMMIT');
    
    return {
      success: true,
      proratedAmount,
      invoice: generatedInvoice,
      checkoutUrl: subscriptionCheckoutUrl || oneOffCheckoutUrl || null
    };
  } catch (err) {
    if (!transactionCommitted) await client.query('ROLLBACK');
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
