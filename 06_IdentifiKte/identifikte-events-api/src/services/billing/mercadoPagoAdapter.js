const GatewayAdapter = require('./gatewayAdapter');
const { v4: uuidv4 } = require('uuid');

class MercadoPagoBillingAdapter extends GatewayAdapter {
  constructor(config = {}) {
    super(config);
    this.providerName = 'mercadopago';
  }

  async charge(amount, currency, paymentMethodDetails, billingDetails) {
    // Stub implementation
    console.log(`[MercadoPago Stub] Charging ${amount} ${currency}`);
    
    // Simulate API call delay
    await new Promise((resolve) => setTimeout(resolve, 500));

    // For testing purposes, if amount is negative or 0 it should fail or not be called.
    if (amount <= 0) {
      return {
        success: false,
        status: 'failed',
        error: 'Amount must be greater than 0',
      };
    }

    return {
      success: true,
      transactionId: `mp_${uuidv4()}`,
      status: 'success',
    };
  }

  async refund(transactionId, amount) {
    console.log(`[MercadoPago Stub] Refunding ${amount} for tx ${transactionId}`);
    return {
      success: true,
      refundId: `mp_ref_${uuidv4()}`,
      status: 'success',
    };
  }

  async getStatus(transactionId) {
    return 'success';
  }
}

module.exports = MercadoPagoBillingAdapter;
