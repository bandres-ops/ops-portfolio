const AppError = require('../utils/appError');
const db = require('../config/db');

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
  // TODO: Integrate with Mercado Pago Split Payment. For now, simulate a direct top-up.
  const client = await db.pool.connect();
  try {
    const { eventId } = req.params;
    const attendeeId = req.attendee.id;
    const { amount } = req.body;

    if (!amount || amount <= 0) {
      throw new AppError('Monto inválido', 400, 'BAD_REQUEST');
    }

    await client.query('BEGIN');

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

    // Create transaction
    const { rows: txRows } = await client.query(
      `
      INSERT INTO wallet_transactions (wallet_id, type, amount, description)
      VALUES ($1, 'TOPUP', $2, 'Recarga de Saldo')
      RETURNING *
      `,
      [wallet.id, amount]
    );

    // Update balance
    const { rows: updatedWallet } = await client.query(
      `
      UPDATE wallets SET balance = balance + $1, updated_at = NOW()
      WHERE id = $2
      RETURNING *
      `,
      [amount, wallet.id]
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
  try {
    const { eventId } = req.params;
    const { name, description, user_id } = req.body;

    const { rows } = await db.query(
      `
      INSERT INTO vendors (event_id, name, description, user_id)
      VALUES ($1, $2, $3, $4)
      RETURNING *
      `,
      [eventId, name, description, user_id]
    );

    res.json({
      success: true,
      data: rows[0]
    });
  } catch (err) {
    next(err);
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

module.exports = {
  getWalletBalance,
  getWalletTransactions,
  topupWallet,
  getVendorProfile,
  chargeWallet,
  createVendor,
  getVendors
};
