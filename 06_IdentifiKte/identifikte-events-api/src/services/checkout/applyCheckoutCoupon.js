const { roundCents: toMinorUnits } = require('../ticketPricing');
const { currencyFractionDigits } = require('../ticketPricing');
const { AppError } = require('../../middleware/errorHandler');
const applyCheckoutCoupon = async ({
  submission,
  client,
  event,
  orgCurrency,
  selectedTicket,
  configuredTicketSubtotal,
  dynamicTotal,
  additionalData,
}) => {
  const couponCode = submission.coupon_code ? String(submission.coupon_code).trim().toUpperCase() : null;

  if (couponCode) {
    const couponRes = await client.query(
      `SELECT * FROM event_coupons WHERE event_id = $1 AND code = $2 FOR UPDATE`,
      [event.id, couponCode]
    );
    if (couponRes.rows.length > 0) {
      const coupon = couponRes.rows[0];
      const now = new Date();

      const isStarted = !coupon.valid_from || new Date(coupon.valid_from) <= now;
      const isNotExpired = !coupon.valid_until || new Date(coupon.valid_until) >= now;
      const hasUsesLeft = coupon.usage_limit === null || coupon.times_used < coupon.usage_limit;

      if (isStarted && isNotExpired && hasUsesLeft) {
        const discountVal = Number(coupon.discount_value);
        if (coupon.discount_type !== 'percentage') toMinorUnits(discountVal, orgCurrency);

        const discountBase = selectedTicket ? configuredTicketSubtotal : dynamicTotal;
        let discounted = discountBase;
        if (coupon.discount_type === 'percentage') {
          discounted = discountBase - discountBase * (discountVal / 100);
        } else {
          discounted = discountBase - discountVal;
        }
        const roundedDiscounted = Number(
          Math.max(0, discounted).toFixed(currencyFractionDigits(orgCurrency))
        );
        if (selectedTicket) configuredTicketSubtotal = roundedDiscounted;
        else dynamicTotal = roundedDiscounted;

        additionalData.applied_coupon = {
          code: coupon.code,
          discount_type: coupon.discount_type,
          discount_value: discountVal,
        };

        await client.query(`UPDATE event_coupons SET times_used = times_used + 1 WHERE id = $1`, [coupon.id]);
      } else {
        throw new AppError('El código de descuento no es válido o ha expirado.', 400, 'INVALID_COUPON');
      }
    } else {
      throw new AppError('El código de descuento no es válido.', 400, 'INVALID_COUPON');
    }
  }
  return { dynamicTotal, configuredTicketSubtotal };
};
module.exports = { applyCheckoutCoupon };
