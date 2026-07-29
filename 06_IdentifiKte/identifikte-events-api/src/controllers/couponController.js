const CouponService = require('../services/CouponService');

const getCoupons = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const coupons = await CouponService.getCoupons(eventId);
    res.json({ success: true, data: coupons });
  } catch (err) {
    next(err);
  }
};

const createCoupon = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const newCoupon = await CouponService.createCoupon(eventId, req.body);
    res.status(201).json({ success: true, data: newCoupon });
  } catch (err) {
    next(err);
  }
};

const deleteCoupon = async (req, res, next) => {
  try {
    const { eventId, couponId } = req.params;
    await CouponService.deleteCoupon(eventId, couponId);
    res.json({ success: true, message: 'Cupón eliminado exitosamente' });
  } catch (err) {
    next(err);
  }
};

const validateCouponPublic = async (req, res, next) => {
  try {
    const { slug } = req.params;
    const { code } = req.body;
    
    const validatedData = await CouponService.validateCouponForPublic(slug, code);
    
    res.json({
      success: true,
      data: validatedData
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
