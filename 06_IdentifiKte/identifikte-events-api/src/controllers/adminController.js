const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { registrationSortFields } = require('../validation/requestSchemas');

const registrationSortColumns = registrationSortFields.reduce((acc, field) => {
  acc[field] = field;
  return acc;
}, {});

// GET /api/events/:eventId/registrations
const getRegistrations = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { page = 1, limit = 50, status, search, sort = 'created_at' } = req.query;
    const offset = (page - 1) * limit;
    const sortColumn = registrationSortColumns[sort];

    if (!sortColumn) {
      throw new AppError('Parámetro sort inválido', 400, 'VALIDATION_ERROR');
    }

    let conditions = [`r.event_id = $1`];
    let params = [eventId];
    let idx = 2;

    if (status) {
      conditions.push(`r.payment_status = $${idx++}`);
      params.push(status);
    }
    if (search) {
      conditions.push(`(r.full_name ILIKE $${idx} OR r.email ILIKE $${idx})`);
      params.push(`%${search}%`);
      idx++;
    }

    const where = `WHERE ${conditions.join(' AND ')}`;

    const countResult = await db.query(
      `SELECT COUNT(*) FROM registrations r ${where}`, params
    );

    const result = await db.query(
      `SELECT r.*, r.qr_code AS "qrCodeValue"
       FROM registrations r
       ${where}
       ORDER BY r.${sortColumn} DESC
       LIMIT $${idx++} OFFSET $${idx++}`,
      [...params, limit, offset]
    );

    const statsResult = await db.query(
      `SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE payment_status = 'paid') AS paid,
        COUNT(*) FILTER (WHERE payment_status = 'pending') AS pending,
        COUNT(*) FILTER (WHERE checked_in = true) AS checked_in
       FROM registrations WHERE event_id = $1`,
      [eventId]
    );

    res.json({
      success: true,
      data: {
        registrations: result.rows,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: parseInt(countResult.rows[0].count),
          pages: Math.ceil(countResult.rows[0].count / limit),
        },
        stats: statsResult.rows[0],
      },
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/events/:eventId/registrations/:regId/mark-paid
const markPaid = async (req, res, next) => {
  try {
    const { eventId, regId } = req.params;
    const { notes } = req.body;

    const result = await db.query(
      `UPDATE registrations
       SET payment_status = 'paid', paid_at = NOW(), notes = COALESCE($1, notes), updated_at = NOW()
       WHERE id = $2 AND event_id = $3
       RETURNING *`,
      [notes, regId, eventId]
    );

    if (result.rows.length === 0) throw new AppError('Inscripción no encontrada', 404, 'NOT_FOUND');

    // Aquí se dispararía la generación del QR y envío de email (se implementará en Fase 3)
    res.json({
      success: true,
      data: {
        registration: result.rows[0],
        qrSent: false,
        deliveryMethod: 'email',
      },
    });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/events/:eventId/registrations/:regId
const cancelRegistration = async (req, res, next) => {
  try {
    const { eventId, regId } = req.params;
    await db.query(
      `UPDATE registrations SET payment_status = 'refunded', updated_at = NOW() WHERE id = $1 AND event_id = $2`,
      [regId, eventId]
    );
    res.json({ success: true, message: 'Inscripción cancelada' });
  } catch (err) {
    next(err);
  }
};

// GET /api/events/:eventId/stats
const getEventStats = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const result = await db.query(
      `SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE payment_status = 'paid') AS paid,
        COUNT(*) FILTER (WHERE payment_status = 'pending') AS pending,
        COUNT(*) FILTER (WHERE checked_in = true) AS checked_in,
        COALESCE(SUM(ticket_price) FILTER (WHERE payment_status = 'paid'), 0) AS revenue
       FROM registrations WHERE event_id = $1`,
      [eventId]
    );
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
};

module.exports = { getRegistrations, markPaid, cancelRegistration, getEventStats };
