const db = require('../config/database');
const MercadoPagoSaaSAdapter = require('../services/billing/mercadoPagoSaaSAdapter');
const { logger } = require('../config/logger');

const saasMercadoPagoWebhook = async (req, res, next) => {
  try {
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
      const orgId = mpSub.external_reference; // We passed org ID here
      const status = mpSub.status; // 'authorized', 'cancelled', etc.

      if (!orgId) return res.sendStatus(200);

      // Update DB
      if (status === 'authorized') {
        await db.query(`UPDATE subscriptions SET status = 'active', updated_at = NOW() WHERE organization_id = $1`, [orgId]);
        // Also we would create an invoice record here for the successful payment
        await db.query(`
          INSERT INTO invoices (organization_id, amount, status, paid_at) 
          VALUES ($1, $2, 'paid', NOW())
        `, [orgId, mpSub.auto_recurring.transaction_amount]);
      } else if (status === 'cancelled' || status === 'paused') {
        await db.query(`UPDATE subscriptions SET status = $1, updated_at = NOW() WHERE organization_id = $2`, [status, orgId]);
      }
    }

    // MercadoPago webhooks expect a 200 OK fast
    res.status(200).send('OK');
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
