const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { verifyWebhookSignature } = require('../services/mercadoPagoService');
const { logger } = require('../config/logger');
const { MERCADOPAGO_ACCESS_TOKEN } = require('../config/appConfig');
const { mapMercadoPagoStatus } = require('../services/mercadoPagoService');
const { claimWebhookReceipt, finishWebhookReceipt } = require('../services/providerWebhookReceiptService');
const { WEBHOOK_RECEIPT_DOMAINS } = require('../services/paymentContexts');

const MP_API_BASE_URL = 'https://api.mercadopago.com';

const fetchMpEntity = async (path) => {
  const token = MERCADOPAGO_ACCESS_TOKEN?.trim();
  const response = await fetch(`${MP_API_BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!response.ok) {
    throw new AppError(`Error al consultar MP: ${path}`, 502);
  }
  return response.json();
};

const handlePayment = async (client, paymentId) => {
  const payment = await fetchMpEntity(`/v1/payments/${paymentId}`);
  const status = mapMercadoPagoStatus(payment.status);
  const providerCurrency = String(payment.currency_id || '').trim().toUpperCase();
  if (!providerCurrency) throw new AppError('El pago de Mercado Pago no incluyó moneda.', 502, 'SAAS_PAYMENT_CURRENCY_MISSING');

  // ESCUDO DE IDEMPOTENCIA: Evitar registrar el mismo cobro dos veces
  const existingPaymentRes = await client.query(
    `SELECT id FROM payments WHERE provider_payment_id = $1`, 
    [String(payment.id)]
  );
  if (existingPaymentRes.rows.length > 0) return; // Ya fue procesado

  // Determine if it's a one-off invoice or a recurring subscription payment
  const isOneOff = payment.metadata && payment.metadata.is_saas_billing;
  
  if (isOneOff) {
    const invoiceId = payment.metadata.invoice_id;
    if (!invoiceId) return; // Not our billing payment

    // Lock the invoice
    const invoiceRes = await client.query(`SELECT * FROM invoices WHERE id = $1 FOR UPDATE`, [invoiceId]);
    if (invoiceRes.rows.length === 0) return;
    const invoice = invoiceRes.rows[0];

    const transactionCurrency = providerCurrency;
    if (invoice.currency && invoice.currency !== transactionCurrency) {
      throw new AppError('La moneda del pago no coincide con la factura.', 409, 'SAAS_PAYMENT_CURRENCY_MISMATCH');
    }

    if (payment.metadata.organization_id
      && String(payment.metadata.organization_id) !== String(invoice.organization_id)) {
      return;
    }

    // Finalize the pending checkout payment when possible, otherwise create
    // the provider payment record for webhooks arriving without a local row.
    const pendingPaymentRes = await client.query(
      `
        SELECT id FROM payments
        WHERE invoice_id = $1 AND status = 'pending'
        ORDER BY created_at DESC
        LIMIT 1
        FOR UPDATE
      `,
      [invoice.id]
    );
    const paymentMetadata = {
      provider_status: payment.status,
      invoice_id: invoice.id,
      organization_id: invoice.organization_id,
      is_saas_billing: true,
    };

    if (pendingPaymentRes.rows.length > 0) {
      await client.query(
        `
          UPDATE payments
          SET amount = $1, currency = $2, provider_payment_id = $3, status = $4,
              metadata = COALESCE(metadata, '{}'::jsonb) || $5::jsonb, updated_at = NOW()
          WHERE id = $6
        `,
        [payment.transaction_amount, transactionCurrency, String(payment.id), status, JSON.stringify(paymentMetadata), pendingPaymentRes.rows[0].id]
      );
    } else {
      await client.query(
        `
          INSERT INTO payments (organization_id, invoice_id, amount, currency, provider, provider_payment_id, status, metadata)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        `,
        [invoice.organization_id, invoice.id, payment.transaction_amount, transactionCurrency, 'mercadopago', payment.id, status, paymentMetadata]
      );
    }

    const invoiceStatus = {
      paid: 'paid',
      failed: 'failed',
      cancelled: 'cancelled',
    }[status];
    if (invoiceStatus && invoice.status !== 'paid') {
      await client.query(
        `UPDATE invoices SET currency = COALESCE(currency, $3), status = $2, paid_at = CASE WHEN $2 = 'paid' THEN NOW() ELSE paid_at END, updated_at = NOW() WHERE id = $1`,
        [invoice.id, invoiceStatus, transactionCurrency]
      );
    }
  } else {
    // Possibly a recurring preapproval payment
    const subscriptionId = payment.external_reference;
    if (!subscriptionId) return;

    // Check if subscription exists
    const subRes = await client.query(`SELECT * FROM subscriptions WHERE id = $1 FOR UPDATE`, [subscriptionId]);
    if (subRes.rows.length === 0) return; // Not ours
    
    const subscription = subRes.rows[0];

    // It's a renewal! Create an invoice for this period
    const invoiceRes = await client.query(
      `
        INSERT INTO invoices (organization_id, subscription_id, amount, currency, status, description, paid_at)
        VALUES ($1, $2, $3, $4, $5, $6, NOW())
        RETURNING *
      `,
      [subscription.organization_id, subscription.id, payment.transaction_amount, providerCurrency, status === 'paid' ? 'paid' : 'draft', 'Renovación de Suscripción']
    );

    const invoice = invoiceRes.rows[0];

    await client.query(
      `
        INSERT INTO payments (organization_id, invoice_id, amount, currency, provider, provider_payment_id, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `,
      [subscription.organization_id, invoice.id, payment.transaction_amount, providerCurrency, 'mercadopago', payment.id, status]
    );

    if (status === 'paid') {
      // Extend the subscription by 1 month
      await client.query(
        `UPDATE subscriptions SET current_period_end = current_period_end + INTERVAL '1 month', updated_at = NOW() WHERE id = $1`,
        [subscription.id]
      );
      
      await client.query(
        `INSERT INTO subscription_history (organization_id, subscription_id, change_type) VALUES ($1, $2, 'renewal')`,
        [subscription.organization_id, subscription.id]
      );
    }
  }
};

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
