const CouponRepository = require('../repositories/CouponRepository');
const EventRepository = require('../repositories/EventRepository');
const { AppError } = require('../middleware/errorHandler');

class CouponService {
  async getCoupons(eventId) {
    return await CouponRepository.findByEventId(eventId);
  }

  async createCoupon(eventId, data) {
    const { code, discount_type, discount_value } = data;

    if (!code || !discount_type || !discount_value) {
      throw new AppError('Código, tipo y valor del descuento son requeridos', 400);
    }
    
    if (discount_type !== 'percentage' && discount_type !== 'fixed') {
      throw new AppError('Tipo de descuento inválido (percentage o fixed)', 400);
    }

    const uppercaseCode = String(code).trim().toUpperCase();

    const existing = await CouponRepository.findByCodeAndEvent(eventId, uppercaseCode);
    if (existing) {
      throw new AppError('El código de cupón ya existe para este evento', 400);
    }

    const newCoupon = await CouponRepository.create({
      ...data,
      event_id: eventId,
      code: uppercaseCode
    });

    return newCoupon;
  }

  async deleteCoupon(eventId, couponId) {
    const deleted = await CouponRepository.delete(eventId, couponId);
    if (!deleted) {
      throw new AppError('Cupón no encontrado', 404);
    }
  }

  async validateCouponForPublic(slug, code) {
    if (!code) {
      throw new AppError('Código requerido', 400);
    }

    const uppercaseCode = String(code).trim().toUpperCase();

    const eventId = await EventRepository.findActiveIdBySlug(slug);
    if (!eventId) {
      throw new AppError('Evento no encontrado o inactivo', 404);
    }

    const coupon = await CouponRepository.findByCodeAndEvent(eventId, uppercaseCode);
    if (!coupon) {
      throw new AppError('Código de descuento inválido', 404, 'COUPON_NOT_FOUND');
    }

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

    return {
      code: coupon.code,
      discount_type: coupon.discount_type,
      discount_value: Number(coupon.discount_value)
    };
  }
}

module.exports = new CouponService();
