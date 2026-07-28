const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

const getCoupons = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    
    // Check if event belongs to org/admin logic could go here if needed, 
    // but the route is likely protected by authorizeEvent modifier.

    const result = await db.query(
      `SELECT * FROM event_coupons WHERE event_id = $1 ORDER BY created_at DESC`,
      [eventId]
    );

    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
};

const createCoupon = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { code, discount_type, discount_value, usage_limit, valid_from, valid_until } = req.body;

    if (!code || !discount_type || !discount_value) {
      throw new AppError('Código, tipo y valor del descuento son requeridos', 400);
    }
    
    if (discount_type !== 'percentage' && discount_type !== 'fixed') {
      throw new AppError('Tipo de descuento inválido (percentage o fixed)', 400);
    }

    const uppercaseCode = String(code).trim().toUpperCase();

    // Check if code already exists for this event
    const exists = await db.query(
      `SELECT id FROM event_coupons WHERE event_id = $1 AND code = $2`,
      [eventId, uppercaseCode]
    );

    if (exists.rows.length > 0) {
      throw new AppError('El código de cupón ya existe para este evento', 400);
    }

    const result = await db.query(
      `INSERT INTO event_coupons (event_id, code, discount_type, discount_value, usage_limit, valid_from, valid_until)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [eventId, uppercaseCode, discount_type, discount_value, usage_limit || null, valid_from || null, valid_until || null]
    );

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
};

const deleteCoupon = async (req, res, next) => {
  try {
    const { eventId, couponId } = req.params;

    const result = await db.query(
      `DELETE FROM event_coupons WHERE id = $1 AND event_id = $2 RETURNING id`,
      [couponId, eventId]
    );

    if (result.rows.length === 0) {
      throw new AppError('Cupón no encontrado', 404);
    }

    res.json({ success: true, message: 'Cupón eliminado exitosamente' });
  } catch (err) {
    next(err);
  }
};

const validateCouponPublic = async (req, res, next) => {
  try {
    const { slug } = req.params;
    const { code } = req.body;

    if (!code) {
      throw new AppError('Código requerido', 400);
    }

    const uppercaseCode = String(code).trim().toUpperCase();

    // Find event by slug
    const eventRes = await db.query(`SELECT id FROM events_base WHERE slug = $1 AND status = 'active'`, [slug]);
    if (eventRes.rows.length === 0) {
      throw new AppError('Evento no encontrado o inactivo', 404);
    }
    const eventId = eventRes.rows[0].id;

    // Find coupon
    const couponRes = await db.query(
      `SELECT * FROM event_coupons WHERE event_id = $1 AND code = $2`,
      [eventId, uppercaseCode]
    );

    if (couponRes.rows.length === 0) {
      throw new AppError('Código de descuento inválido', 404, 'COUPON_NOT_FOUND');
    }

    const coupon = couponRes.rows[0];
    const now = new Date();

    if (coupon.valid_from && new Date(coupon.valid_from) > now) {
      throw new AppError('El código de descuento aún no es válido', 400, 'COUPON_NOT_STARTED');
    }

    if (coupon.valid_until && new Date(coupon.valid_until) < now) {
      throw new AppError('El código de descuento ha expirado', 400, 'COUPON_EXPIRED');
    }

    if (coupon.usage_limit !== null && coupon.times_used >= coupon.usage_limit) {
      throw new AppError('El código de descuento ha alcanzado su límite de usos', 400, 'COUPON_LIMIT_REACHED');
    }

    res.json({
      success: true,
      data: {
        code: coupon.code,
        discount_type: coupon.discount_type,
        discount_value: Number(coupon.discount_value)
      }
    });

  } catch (err) {
    next(err);
  }
};

module.exports = {
  getCoupons,
  createCoupon,
  deleteCoupon,
  validateCouponPublic
};
