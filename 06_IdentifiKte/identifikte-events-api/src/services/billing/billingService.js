const db = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');
const MercadoPagoBillingAdapter = require('./mercadoPagoAdapter');
const StripeAdapter = require('./stripeAdapter');

const adapters = {
  mercadopago: new MercadoPagoBillingAdapter(),
  stripe: new StripeAdapter(),
};

/**
 * Creates an invoice in the system.
 */
const generateInvoice = async ({ organizationId, subscriptionId, amount, description, periodStart, periodEnd, status = 'draft', client = db }) => {
  const result = await client.query(
    `
      INSERT INTO invoices (
        organization_id, subscription_id, amount, status, 
        description, billing_period_start, billing_period_end
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `,
    [organizationId, subscriptionId, amount, status, description, periodStart, periodEnd]
  );
  return result.rows[0];
};

/**
 * Process payment for an invoice using the specified gateway.
 */
const processPayment = async ({ invoiceId, provider = 'mercadopago', paymentMethodDetails = {} }) => {
  const client = await db.pool.connect();
  
  try {
    await client.query('BEGIN');

    // 1. Get the invoice
    const invoiceResult = await client.query(
      `SELECT * FROM invoices WHERE id = $1 FOR UPDATE`,
      [invoiceId]
    );

    if (invoiceResult.rows.length === 0) {
      throw new AppError('Factura no encontrada', 404);
    }

    const invoice = invoiceResult.rows[0];

    if (invoice.status === 'paid') {
      throw new AppError('La factura ya se encuentra pagada', 400);
    }

    // 2. Determine Gateway
    const adapter = adapters[provider];
    if (!adapter) {
      throw new AppError(`Proveedor de pago no soportado: ${provider}`, 400);
    }

    // 3. Process Charge via Gateway Adapter
    const chargeResult = await adapter.charge(invoice.amount, 'USD', paymentMethodDetails, {});

    // 4. Record the Payment
    const paymentResult = await client.query(
      `
        INSERT INTO payments (
          organization_id, invoice_id, amount, currency, provider, 
          provider_payment_id, status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *
      `,
      [
        invoice.organization_id,
        invoice.id,
        invoice.amount,
        'USD',
        provider,
        chargeResult.transactionId || null,
        chargeResult.status,
      ]
    );

    // 5. Update Invoice status
    if (chargeResult.success) {
      await client.query(
        `
          UPDATE invoices 
          SET status = 'paid', paid_at = NOW(), updated_at = NOW() 
          WHERE id = $1
        `,
        [invoice.id]
      );
    } else {
      // In a real app, you might set it to 'failed' or leave as 'draft'
    }

    await client.query('COMMIT');
    
    return {
      payment: paymentResult.rows[0],
      success: chargeResult.success,
      error: chargeResult.error,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

const getInvoices = async (organizationId) => {
  const result = await db.query(
    `SELECT * FROM invoices WHERE organization_id = $1 ORDER BY created_at DESC`,
    [organizationId]
  );
  return result.rows;
};

const getPayments = async (organizationId) => {
  const result = await db.query(
    `SELECT * FROM payments WHERE organization_id = $1 ORDER BY created_at DESC`,
    [organizationId]
  );
  return result.rows;
};

module.exports = {
  generateInvoice,
  processPayment,
  getInvoices,
  getPayments,
};
