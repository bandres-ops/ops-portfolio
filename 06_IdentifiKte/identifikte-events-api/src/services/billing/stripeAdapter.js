const GatewayAdapter = require('./gatewayAdapter');
const { AppError } = require('../../middleware/errorHandler');

const stripeNotActive = () => new AppError(
  'Stripe no está activo. El billing productivo utiliza Mercado Pago.',
  501,
  'STRIPE_NOT_ACTIVE'
);

class StripeAdapter extends GatewayAdapter {
  constructor(config = {}) {
    super(config);
    this.providerName = 'stripe';
  }

  async charge(amount, currency, paymentMethodDetails, billingDetails) {
    throw stripeNotActive();
  }

  async createCheckout() {
    throw new AppError('Stripe checkout está deshabilitado; use Mercado Pago.', 501, 'CHECKOUT_NOT_SUPPORTED');
  }

  async refund(transactionId, amount) {
    throw stripeNotActive();
  }

  async getStatus(transactionId) {
    throw stripeNotActive();
  }
}

module.exports = StripeAdapter;
