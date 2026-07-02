const SmtpProvider = require('./SmtpProvider');
const ResendProvider = require('./ResendProvider');
const MailgunProvider = require('./MailgunProvider');
const PostmarkProvider = require('./PostmarkProvider');
const SesProvider = require('./SesProvider');

class EmailProviderFactory {
  /**
   * Creates an instance of an Email Provider Adapter based on the configuration.
   * @param {Object} config - The email settings configuration from the organization
   */
  static create(config) {
    if (!config || !config.provider) {
      throw new Error('Configuración de email inválida');
    }

    switch (config.provider) {
      case 'smtp':
        return new SmtpProvider(config);
      case 'resend':
        return new ResendProvider(config);
      case 'mailgun':
        return new MailgunProvider(config);
      case 'postmark':
        return new PostmarkProvider(config);
      case 'ses':
        return new SesProvider(config);
      default:
        throw new Error(`Proveedor de email no soportado: ${config.provider}`);
    }
  }
}

module.exports = EmailProviderFactory;
