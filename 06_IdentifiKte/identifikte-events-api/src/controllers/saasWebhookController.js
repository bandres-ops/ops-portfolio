const db = require('../config/database');
const { verifyWebhookSignature } = require('../services/mercadoPagoService');
const { logger } = require('../config/logger');
const { claimWebhookReceipt, finishWebhookReceipt } = require('../services/providerWebhookReceiptService');
const { WEBHOOK_RECEIPT_DOMAINS } = require('../services/paymentContexts');

const { fetchMpEntity } = require('../services/billing/saasProviderService');
const { handlePayment } = require('../services/billing/saasPaymentService');
const { runWithGlobalContext } = require('../middleware/tenantContext');

const handlePreapproval = async (client, preapprovalId) => {
  const preapproval = await fetchMpEntity(`/preapproval/${preapprovalId}`);
  const subscriptionId = preapproval.external_reference;
  if (!subscriptionId) return;

  const subscriptionResult = await client.query(`SELECT id, organization_id, plan_id FROM subscriptions WHERE id = $1 FOR UPDATE`, [subscriptionId]);
  const subscription = subscriptionResult.rows[0];
  if (!subscription) return;
  await client.query(
    `UPDATE subscriptions SET provider_subscription_id = COALESCE(provider_subscription_id,$1), updated_at = NOW() WHERE id = $2`,
    [String(preapproval.id || preapprovalId), subscriptionId]
  );

  if (preapproval.status === 'authorized') {
    await client.query(
      `UPDATE subscriptions SET status = 'active', provider_checkout_url = NULL, updated_at = NOW() WHERE id = $1 AND status IN ('pending_payment','pending')`,
      [subscriptionId]
    );
    await client.query(`UPDATE organizations SET active_plan_id = $1 WHERE id = $2`, [subscription.plan_id, subscription.organization_id]);
  } else if (preapproval.status === 'cancelled') {
    await client.query(
      `UPDATE subscriptions SET cancel_at_period_end = true, updated_at = NOW() WHERE id = $1`,
      [subscriptionId]
    );
  }
};

const saasWebhook = async (req, res, next) => {
  try {
    verifyWebhookSignature(req);
  } catch (err) {
    return res.status(err.statusCode || 403).json({ success: false, error: err.message });
  }

  return runWithGlobalContext({ actor: { type: 'internal_webhook', name: 'mercadopago-saas' }, reason: 'verified-saas-webhook' }, () => processWebhook(req, res, next));
};

const processWebhook = async (req, res, next) => {
  let client = null;
  let webhookReceiptId = null;
  try {
    const topic = req.body.type || req.query.topic;
    const dataId = req.body?.data?.id || req.query.id;

    if (!dataId) {
      return res.status(200).json({ success: true, ignored: true });
    }

    const requestId = req.headers['x-request-id'] || `saas:${topic || 'unknown'}:${dataId}`;
    client = await db.pool.connect();
    await client.query('BEGIN');

    const claim = await claimWebhookReceipt({
      provider: 'mercadopago',
      domain: WEBHOOK_RECEIPT_DOMAINS.saas_billing,
      providerEventId: req.body?.id || dataId,
      providerPaymentId: topic === 'payment' ? dataId : null,
      requestId,
      eventType: topic || 'unknown',
      body: req.body,
    }, { client });

    if (claim.duplicate) {
      await client.query('ROLLBACK');
      return res.status(200).json({ success: true, ignored: true, reason: 'duplicate_webhook' });
    }
    webhookReceiptId = claim.receipt.id;

    if (topic === 'payment') {
      await handlePayment(client, dataId);
    } else if (topic === 'subscription_preapproval') {
      await handlePreapproval(client, dataId);
    }

    await finishWebhookReceipt(webhookReceiptId, topic === 'payment' || topic === 'subscription_preapproval' ? 'processed' : 'ignored', null, { client });
    await client.query('COMMIT');
    res.status(200).json({ success: true });
  } catch (err) {
    if (client) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        logger.warn({ err: rollbackError }, 'Error revirtiendo webhook SaaS');
      }
    }
    if (webhookReceiptId) {
      try {
        await finishWebhookReceipt(webhookReceiptId, 'failed', err);
      } catch (receiptError) {
        logger.warn({ err: receiptError, webhookReceiptId }, 'Error finalizando receipt fallido de SaaS');
      }
    }
    logger.error({ err }, 'Error procesando webhook de SaaS');
    next(err);
  } finally {
    client?.release();
  }
};

module.exports = {
  saasWebhook,
  handlePayment,
};
