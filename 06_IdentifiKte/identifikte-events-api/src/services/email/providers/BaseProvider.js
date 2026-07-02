class BaseProvider {
  constructor(config) {
    this.config = config;
  }

  /**
   * @param {Object} options
   * @param {string} options.to
   * @param {string} options.subject
   * @param {string} options.text
   * @param {string} options.html
   * @param {Array} options.attachments
   * @returns {Promise<string>} messageId
   */
  async send(options) {
    throw new Error('Not implemented');
  }

  getSender() {
    if (this.config.from_name && this.config.from_email) {
      return `${this.config.from_name} <${this.config.from_email}>`;
    }
    return this.config.from_email;
  }
}

module.exports = BaseProvider;
