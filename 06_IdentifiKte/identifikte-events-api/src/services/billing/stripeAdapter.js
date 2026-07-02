const GatewayAdapter = require('./gatewayAdapter');
const { v4: uuidv4 } = require('uuid');

class StripeAdapter extends GatewayAdapter {
  constructor(config = {}) {
    super(config);
    this.providerName = 'stripe';
  }

  async charge(amount, currency, paymentMethodDetails, billingDetails) {
    // Stub implementation
    console.log(`[Stripe Stub] Charging ${amount} ${currency}`);
    
    await new Promise((resolve) => setTimeout(resolve, 500));

    if (amount <= 0) {
      return {
        success: false,
        status: 'failed',
        error: 'Amount must be greater than 0',
      };
    }

    return {
      success: true,
      transactionId: `pi_${uuidv4()}`,
      status: 'success',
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
