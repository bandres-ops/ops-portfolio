const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { verifyWebhookSignature } = require('../services/mercadoPagoService');
const { logger } = require('../config/logger');
const { MERCADOPAGO_ACCESS_TOKEN } = require('../config/appConfig');
const { mapMercadoPagoStatus } = require('../services/mercadoPagoService');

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

  // Determine if it's a one-off invoice or a recurring subscription payment
  const isOneOff = payment.metadata && payment.metadata.is_saas_billing;
  
  if (isOneOff) {
    const invoiceId = payment.metadata.invoice_id;
    if (!invoiceId) return; // Not our billing payment

    // Lock the invoice
    const invoiceRes = await client.query(`SELECT * FROM invoices WHERE id = $1 FOR UPDATE`, [invoiceId]);
    if (invoiceRes.rows.length === 0) return;
    const invoice = invoiceRes.rows[0];

    // Create payment record
    await client.query(
      `
        INSERT INTO payments (organization_id, invoice_id, amount, currency, provider, provider_payment_id, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `,
      [invoice.organization_id, invoice.id, payment.transaction_amount, 'ARS', 'mercadopago', payment.id, status]
    );

    if (status === 'paid' && invoice.status !== 'paid') {
      await client.query(`UPDATE invoices SET status = 'paid', paid_at = NOW() WHERE id = $1`, [invoice.id]);
    }
  } else {
    // Possibly a recurring preapproval payment
    const subscriptionId = payment.external_reference;
    if (!subscriptionId) return;

    // Check if subscription exists
    const subRes = await client.query(`SELECT * FROM subscriptions WHERE id = $1 FOR UPDATE`, [subscriptionId]);
    if (subRes.rows.length === 0) return; // Not ours
    
    const subscription = subRes.rows[0];

    // Check if an invoice for this payment ID already exists to prevent duplicates
    const existingPaymentRes = await client.query(`SELECT id FROM payments WHERE provider_payment_id = $1`, [String(payment.id)]);
    if (existingPaymentRes.rows.length > 0) return; // Already processed

    // It's a renewal! Create an invoice for this period
    const invoiceRes = await client.query(
      `
        INSERT INTO invoices (organization_id, subscription_id, amount, status, description, paid_at)
        VALUES ($1, $2, $3, $4, $5, NOW())
        RETURNING *
      `,
      [subscription.organization_id, subscription.id, payment.transaction_amount, status === 'paid' ? 'paid' : 'draft', 'Renovación de Suscripción']
    );

    const invoice = invoiceRes.rows[0];

    await client.query(
      `
        INSERT INTO payments (organization_id, invoice_id, amount, currency, provider, provider_payment_id, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `,
      [subscription.organization_id, invoice.id, payment.transaction_amount, 'ARS', 'mercadopago', payment.id, status]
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

  if (preapproval.status === 'cancelled') {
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

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    const topic = req.body.type || req.query.topic;
    const dataId = req.body?.data?.id || req.query.id;

    if (!dataId) {
      return res.status(200).json({ success: true, ignored: true });
    }

    if (topic === 'payment') {
      await handlePayment(client, dataId);
    } else if (topic === 'subscription_preapproval') {
      await handlePreapproval(client, dataId);
    }

    await client.query('COMMIT');
    res.status(200).json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error({ err }, 'Error procesando webhook de SaaS');
    next(err);
  } finally {
    client.release();
  }
};

module.exports = {
  saasWebhook
};
