const { AppError } = require('../middleware/errorHandler');
const db = require('../config/database');
const { hashPassword } = require('./authController');
const { resolveEventBillingContext } = require('../services/billing/planResolutionService');
const { decryptIfEncrypted } = require('../services/cryptoService');

// --- ATTENDEE WALLET --- //

const getWalletBalance = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const attendeeId = req.attendee.id;

    // Get or create wallet for this attendee in this event
    const { rows } = await db.query(
      `
      INSERT INTO wallets (attendee_id, event_id) 
      VALUES ($1, $2)
      ON CONFLICT (attendee_id, event_id) DO UPDATE SET updated_at = NOW()
      RETURNING *
      `,
      [attendeeId, eventId]
    );

    res.json({
      success: true,
      data: rows[0]
    });
  } catch (err) {
    next(err);
  }
};

const getWalletTransactions = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const attendeeId = req.attendee.id;

    const { rows: walletRows } = await db.query(
      `SELECT id FROM wallets WHERE attendee_id = $1 AND event_id = $2`,
      [attendeeId, eventId]
    );

    if (walletRows.length === 0) {
      return res.json({ success: true, data: [] });
    }

    const walletId = walletRows[0].id;

    const { rows } = await db.query(
      `
      SELECT wt.*, vs.vendor_id, v.name as vendor_name
      FROM wallet_transactions wt
      LEFT JOIN vendor_sales vs ON vs.wallet_transaction_id = wt.id
      LEFT JOIN vendors v ON v.id = vs.vendor_id
      WHERE wt.wallet_id = $1
      ORDER BY wt.created_at DESC
      LIMIT 100
      `,
      [walletId]
    );

    res.json({
      success: true,
      data: rows
    });
  } catch (err) {
    next(err);
  }
};

const topupWallet = async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    const { eventId } = req.params;
    const attendeeId = req.attendee.id;
    const { amount } = req.body;

    if (!amount || amount <= 0) {
      throw new AppError('Monto inválido', 400, 'BAD_REQUEST');
    }

    await client.query('BEGIN');

    // Get event to build MP preference
    const { rows: eventRows } = await client.query(
      `SELECT e.*, o.id as organization_id, bd.mp_access_token
       FROM events_base e 
       JOIN organizations o ON e.organization_id = o.id
       LEFT JOIN billing_details bd ON o.id = bd.organization_id
       WHERE e.id = $1 AND e.deleted_at IS NULL`,
      [eventId]
    );

    if (eventRows.length === 0) {
      throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
    }

    const event = eventRows[0];
    const tenantToken = decryptIfEncrypted(event.mp_access_token);
    const billingContext = await resolveEventBillingContext(eventId);
    const feePercent = Number(billingContext.feePercent ?? 0);

    if (!tenantToken) {
      throw new AppError('El organizador de este evento aún no configuró los métodos de pago', 400, 'MP_NOT_CONFIGURED');
    }

    // Get or create wallet and lock it for update
    const { rows: walletRows } = await client.query(
      `
      INSERT INTO wallets (attendee_id, event_id) 
      VALUES ($1, $2)
      ON CONFLICT (attendee_id, event_id) DO UPDATE SET updated_at = NOW()
      RETURNING *
      `,
      [attendeeId, eventId]
    );

    const wallet = walletRows[0];

    // Create transaction in PENDING state
    const { rows: txRows } = await client.query(
      `
      INSERT INTO wallet_transactions (wallet_id, type, amount, description, reference_id)
      VALUES ($1, 'TOPUP', $2, 'Recarga de Saldo', 'PENDING')
      RETURNING *
      `,
      [wallet.id, amount]
    );

    const walletTransaction = txRows[0];

    let marketplaceFeeAmount = 0;
    if (amount > 0) {
      marketplaceFeeAmount = (amount * feePercent) / 100;
    }

    // Generate MercadoPago Checkout Preference
    const mercadoPagoService = require('../services/mercadoPagoService');
    const paymentPreference = await mercadoPagoService.createWalletTopupPreference({
      event,
      walletTransaction,
      amount,
      tenantToken,
      marketplaceFeeAmount
    });

    if (!paymentPreference) {
      throw new AppError('Error al crear preferencia de pago', 500, 'MP_PREFERENCE_FAILED');
    }

    await client.query('COMMIT');

    res.json({
      success: true,
      data: {
        walletTransaction,
        checkout: paymentPreference
      }
    });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
};

// --- VENDOR OPERATIONS --- //

const getVendorProfile = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const userId = req.user.id; // Staff operating the vendor

    const { rows } = await db.query(
      `SELECT * FROM vendors WHERE event_id = $1 AND user_id = $2 AND is_active = true`,
      [eventId, userId]
    );

    res.json({
      success: true,
      data: rows[0] || null
    });
  } catch (err) {
    next(err);
  }
};

const chargeWallet = async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    const { eventId } = req.params;
    const userId = req.user.id; // Staff operating the vendor
    const { attendeeId, amount, description } = req.body; // attendeeId comes from scanning their QR

    if (!amount || amount <= 0) {
      throw new AppError('Monto inválido', 400, 'BAD_REQUEST');
    }

    await client.query('BEGIN');

    // Verify vendor
    const { rows: vendorRows } = await client.query(
      `SELECT * FROM vendors WHERE event_id = $1 AND user_id = $2 AND is_active = true`,
      [eventId, userId]
    );

    if (vendorRows.length === 0) {
      throw new AppError('Comercio no encontrado o inactivo', 403, 'FORBIDDEN');
    }
    const vendor = vendorRows[0];

    // Lock wallet
    const { rows: walletRows } = await client.query(
      `SELECT * FROM wallets WHERE attendee_id = $1 AND event_id = $2 FOR UPDATE`,
      [attendeeId, eventId]
    );

    if (walletRows.length === 0) {
      throw new AppError('El asistente no tiene saldo en este evento', 400, 'BAD_REQUEST');
    }
    const wallet = walletRows[0];

    if (parseFloat(wallet.balance) < parseFloat(amount)) {
      throw new AppError('Saldo insuficiente', 400, 'INSUFFICIENT_FUNDS');
    }

    // Deduct balance
    const { rows: updatedWallet } = await client.query(
      `
      UPDATE wallets SET balance = balance - $1, updated_at = NOW()
      WHERE id = $2
      RETURNING *
      `,
      [amount, wallet.id]
    );

    // Create transaction
    const { rows: txRows } = await client.query(
      `
      INSERT INTO wallet_transactions (wallet_id, type, amount, description)
      VALUES ($1, 'SPEND', $2, $3)
      RETURNING *
      `,
      [wallet.id, -Math.abs(amount), description || 'Compra en Comercio']
    );

    // Register vendor sale
    await client.query(
      `
      INSERT INTO vendor_sales (vendor_id, wallet_transaction_id, amount)
      VALUES ($1, $2, $3)
      `,
      [vendor.id, txRows[0].id, amount]
    );

    await client.query('COMMIT');

    res.json({
      success: true,
      data: {
        wallet: updatedWallet[0],
        transaction: txRows[0]
      }
    });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
};

// --- ADMIN MANAGEMENT --- //

const createVendor = async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    const { eventId } = req.params;
    const { name, description, email, password } = req.body;

    if (!name || !email || !password) {
      throw new AppError('Todos los campos son obligatorios', 400);
    }
    if (String(password).length < 8 || String(password).length > 128) {
      throw new AppError('La contraseña debe tener entre 8 y 128 caracteres', 400, 'WEAK_PASSWORD');
    }

    await client.query('BEGIN');

    // Get event org
    const eventRes = await client.query('SELECT organization_id FROM events WHERE id = $1', [eventId]);
    if (eventRes.rows.length === 0) throw new AppError('Evento no encontrado', 404);
    const orgId = eventRes.rows[0].organization_id;

    // Create or find user
    let user = (await client.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()])).rows[0];
    const hash = await hashPassword(password);
    
    if (!user) {
      user = (await client.query(
        'INSERT INTO users (email, password_hash, full_name, role, organization_id) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [email.toLowerCase(), hash, name, 'staff', orgId]
      )).rows[0];
    } else {
      const existingUser = (await client.query(
        `SELECT organization_id, role, status FROM users WHERE id = $1 FOR UPDATE`,
        [user.id]
      )).rows[0];
      if (!existingUser || String(existingUser.organization_id) !== String(orgId) || existingUser.role !== 'staff' || existingUser.status !== 'active') {
        throw new AppError('El usuario existente no puede asociarse como comercio en este evento', 409, 'USER_ASSOCIATION_NOT_ALLOWED');
      }
      // Existing credentials, MFA state, role, email and token version remain immutable.
    }

    // Add to staff with kiosk role + scanner access
    const permissions = { 'scanner.access': true };
    await client.query(
      `INSERT INTO staff (event_id, user_id, email, full_name, role, permissions, organization_id)
       VALUES ($1, $2, $3, $4, 'kiosk', $5, $6)
       ON CONFLICT (event_id, user_id) DO UPDATE
       SET permissions = staff.permissions || $5::jsonb`,
      [eventId, user.id, email.toLowerCase(), name, JSON.stringify(permissions), orgId]
    );

    // Create vendor
    const { rows } = await client.query(
      `INSERT INTO vendors (event_id, name, description, user_id)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [eventId, name, description || '', user.id]
    );

    await client.query('COMMIT');

    res.status(201).json({
      success: true,
      data: { vendor: { ...rows[0], user_name: name, user_email: email.toLowerCase() } }
    });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
};

const getVendors = async (req, res, next) => {
  try {
    const { eventId } = req.params;

    const { rows } = await db.query(
      `
      SELECT v.*, u.full_name as user_name, u.email as user_email
      FROM vendors v
      LEFT JOIN users u ON u.id = v.user_id
      WHERE v.event_id = $1
      ORDER BY v.created_at DESC
      `,
      [eventId]
    );

    res.json({
      success: true,
      data: rows
    });
  } catch (err) {
    next(err);
  }
};

const deleteVendor = async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    const { eventId, vendorId } = req.params;

    await client.query('BEGIN');

    const vendorRes = await client.query('SELECT user_id FROM vendors WHERE id = $1 AND event_id = $2', [vendorId, eventId]);
    if (vendorRes.rows.length === 0) {
      throw new AppError('Comercio no encontrado', 404);
    }
    const userId = vendorRes.rows[0].user_id;

    await client.query('DELETE FROM vendors WHERE id = $1 AND event_id = $2', [vendorId, eventId]);

    if (userId) {
      await client.query("DELETE FROM staff WHERE event_id = $1 AND user_id = $2 AND role = 'kiosk'", [eventId, userId]);
    }

    await client.query('COMMIT');

    res.json({ success: true, message: 'Comercio eliminado exitosamente' });
  } catch (err) {
    await client.query('ROLLBACK');
    // If it violates foreign key constraint (e.g. transactions exist), throw a readable error
    if (err.code === '23503') {
      next(new AppError('No se puede eliminar el comercio porque ya tiene transacciones registradas.', 400));
    } else {
      next(err);
    }
  } finally {
    client.release();
  }
};

module.exports = {
  getWalletBalance,
  getWalletTransactions,
  topupWallet,
  getVendorProfile,
  chargeWallet,
  createVendor,
  getVendors,
  deleteVendor
};
