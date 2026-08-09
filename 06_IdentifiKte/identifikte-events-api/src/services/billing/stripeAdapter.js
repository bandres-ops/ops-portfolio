const GatewayAdapter = require('./gatewayAdapter');
const { v4: uuidv4 } = require('uuid');

class StripeAdapter extends GatewayAdapter {
  constructor(config = {}) {
    super(config);
    this.providerName = 'stripe';
  }

  async charge(amount, currency, paymentMethodDetails, billingDetails) {
    console.log(`[Stripe] Attempted to charge but gateway is disabled.`);
    return {
      success: false,
      status: 'failed',
      error: 'Stripe payments are currently disabled for this region. Please use MercadoPago.',
    };
  }

  async refund(transactionId, amount) {
    console.log(`[Stripe Stub] Refunding ${amount} for tx ${transactionId}`);
    return {
      success: true,
      refundId: `re_${uuidv4()}`,
      status: 'success',
    };
  }

  async getStatus(transactionId) {
    return 'success';
  }
}

module.exports = StripeAdapter;
