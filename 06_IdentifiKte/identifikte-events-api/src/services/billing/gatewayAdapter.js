/**
 * Abstract class for Billing Gateway Adapters
 */
class GatewayAdapter {
  constructor(config = {}) {
    this.config = config;
  }

  /**
   * Process a charge for a specific amount.
   * @param {number} amount
   * @param {string} currency
   * @param {object} paymentMethodDetails
   * @param {object} billingDetails
   * @returns {Promise<object>} { success: boolean, transactionId: string, status: string, error: string }
   */
  async charge(amount, currency, paymentMethodDetails, billingDetails) {
    throw new Error('Method not implemented');
  }

  /**
   * Create a hosted checkout for an invoice. The invoice is not paid until
   * the provider webhook confirms the resulting payment.
   * @param {object} invoice
   * @param {object} context
   * @returns {Promise<object>} { checkoutUrl: string, preferenceId: string }
   */
  async createCheckout(invoice, context = {}) {
    throw new Error('Method not implemented');
  }

  /**
   * Create a recurring subscription checkout (e.g., MP Preapproval).
   * @param {object} subscription - The internal subscription object.
   * @param {object} plan - The plan object.
   * @returns {Promise<object>} { checkoutUrl: string, providerSubscriptionId: string }
   */
  async createSubscriptionCheckout(subscription, plan) {
    throw new Error('Method not implemented');
  }

  /**
   * Create a one-off checkout (e.g., MP Preference) for a specific invoice.
   * @param {object} invoice - The internal invoice object.
   * @param {string} description - The description of the charge.
   * @returns {Promise<object>} { checkoutUrl: string, preferenceId: string }
   */
  async createOneOffCheckout(invoice, description) {
    throw new Error('Method not implemented');
  }

  /**
   * Cancel an active subscription in the payment gateway.
   * @param {string} providerSubscriptionId
   * @returns {Promise<boolean>}
   */
  async cancelSubscription(providerSubscriptionId) {
    throw new Error('Method not implemented');
  }

  /**
   * Process a refund for a specific transaction.
   * @param {string} transactionId
   * @param {number} amount
   * @returns {Promise<object>} { success: boolean, refundId: string, status: string, error: string }
   */
  async refund(transactionId, amount) {
    throw new Error('Method not implemented');
  }

  /**
   * Fetch the status of a specific transaction.
   * @param {string} transactionId
   * @returns {Promise<string>} 'success', 'pending', 'failed'
   */
  async getStatus(transactionId) {
    throw new Error('Method not implemented');
  }
}

module.exports = GatewayAdapter;
