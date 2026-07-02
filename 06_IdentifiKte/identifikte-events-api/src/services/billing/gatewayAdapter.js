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
