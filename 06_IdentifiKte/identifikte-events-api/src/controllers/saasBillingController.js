const db = require('../config/database');
const MercadoPagoSaaSAdapter = require('../services/billing/mercadoPagoSaaSAdapter');
const { logger } = require('../config/logger');
const { runWithGlobalContext } = require('../middleware/tenantContext');
const { verifyWebhookSignature } = require('../services/mercadoPagoService');

const saasMercadoPagoWebhook = async (req, res, next) => {
  try {
    // A global tenant operation is only reachable after provider verification.
    verifyWebhookSignature(req);
    // Signed provider callbacks are an explicit internal global operation;
    // they are not associated with the caller's organization.
    return await runWithGlobalContext({
      actor: { type: 'internal_webhook', provider: 'mercadopago', name: 'saas-billing' },
      reason: 'process-signed-saas-billing-webhook',
    }, async () => {
    // In a real scenario, we'd verify the MP signature here, just like in paymentController.js
    // For now, we'll process the data assuming it's valid if it comes in the expected format.

    const { type, data, action } = req.body;

    logger.info({ body: req.body }, 'Recibido Webhook SaaS de MercadoPago');

    if (type === 'subscription_preapproval') {
      const subscriptionId = data.id;

      // When MP charges a preapproval subscription, we should check its status
      // We can fetch the subscription using the REST API to get details.
      const accessToken = MercadoPagoSaaSAdapter.getAccessToken();
      const mpRes = await fetch(`https://api.mercadopago.com/preapproval/${subscriptionId}`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });

      if (!mpRes.ok) {
        logger.error({ status: mpRes.status }, 'Failed to fetch MP subscription details');
        return res.sendStatus(200);
      }

      const mpSub = await mpRes.json();
      const subId = mpSub.external_reference; // We passed subscription ID here
      const status = mpSub.status; // 'authorized', 'cancelled', etc.

      if (!subId) return res.sendStatus(200);

      // Find the subscription to get the orgId
      const subResult = await db.query(`SELECT organization_id, plan_id FROM subscriptions WHERE id = $1`, [subId]);
      if (subResult.rows.length === 0) return res.sendStatus(200);
      
      const orgId = subResult.rows[0].organization_id;
      const planId = subResult.rows[0].plan_id;

      // Update DB
      if (status === 'authorized') {
        const invoiceCurrency = String(mpSub.auto_recurring?.currency_id || '').trim().toUpperCase();
        if (!invoiceCurrency) throw new Error('SAAS_INVOICE_CURRENCY_REQUIRED');
        await db.query(`UPDATE subscriptions SET status = 'active', updated_at = NOW() WHERE id = $1`, [subId]);
        await db.query(`UPDATE organizations SET active_plan_id = $1 WHERE id = $2`, [planId, orgId]);
        // Also we would create an invoice record here for the successful payment
        await db.query(`
          INSERT INTO invoices (organization_id, amount, currency, status, paid_at)
          VALUES ($1, $2, $3, 'paid', NOW())
        `, [orgId, mpSub.auto_recurring.transaction_amount, invoiceCurrency]);
      } else if (status === 'cancelled' || status === 'paused') {
        await db.query(`UPDATE subscriptions SET status = $1, updated_at = NOW() WHERE id = $2`, [status, subId]);
      }
    } else if (type === 'payment' || action === 'payment.created') {
      const paymentId = data.id;
      const accessToken = MercadoPagoSaaSAdapter.getAccessToken();
      const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });

      if (mpRes.ok) {
        const mpPayment = await mpRes.json();
        if (mpPayment.status === 'approved' && mpPayment.external_reference) {
          const invoiceId = mpPayment.external_reference;
          // Find invoice
          const invRes = await db.query(`SELECT * FROM invoices WHERE id = $1`, [invoiceId]);
          if (invRes.rows.length > 0) {
            const invoice = invRes.rows[0];
            await db.query(`UPDATE invoices SET status = 'paid', paid_at = NOW() WHERE id = $1`, [invoiceId]);
            
            // Now find the pending subscription history for this organization
            const histRes = await db.query(`
              SELECT * FROM subscription_history 
              WHERE organization_id = $1 AND change_type = 'upgrade'
              ORDER BY created_at DESC LIMIT 1
            `, [invoice.organization_id]);
            
            if (histRes.rows.length > 0) {
              const hist = histRes.rows[0];
              // Update plan
              await db.query(`UPDATE subscriptions SET plan_id = $1, status = 'active' WHERE id = $2`, [hist.new_plan_id, hist.subscription_id]);
              await db.query(`UPDATE organizations SET active_plan_id = $1 WHERE id = $2`, [hist.new_plan_id, invoice.organization_id]);
            }
          }
        }
      }
    }

    // MercadoPago webhooks expect a 200 OK fast
    res.status(200).send('OK');
    });
  } catch (error) {
    logger.error({ err: error }, 'Error en Webhook SaaS de MercadoPago');
    // Still return 200 to prevent MP from retrying continuously on an unrecoverable logic error, 
    // unless it's a network issue we want to retry.
    res.status(200).send('OK');
  }
};

module.exports = {
  saasMercadoPagoWebhook
};
