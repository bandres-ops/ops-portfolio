const { PAYMENTS_ENABLED } = require('../../config/env');
const { AppError } = require('../../middleware/errorHandler');
const assertCheckoutPaymentAllowed = ({ buyerTotal }) => {
  if (buyerTotal > 0 && !PAYMENTS_ENABLED) {
    throw new AppError('Los pagos no están disponibles en este momento.', 503, 'PAYMENTS_UNAVAILABLE');
  }
};
module.exports = { assertCheckoutPaymentAllowed };
