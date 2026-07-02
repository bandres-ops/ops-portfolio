const SmtpProvider = require('./SmtpProvider');

class SesProvider extends SmtpProvider {
  constructor(config) {
    // Convert SES config to SMTP config
    const smtpConfig = {
      ...config,
      credentials: {
        host: `email-smtp.${config.credentials.region}.amazonaws.com`,
        port: 465,
        user: config.credentials.smtp_username,
        pass: config.credentials.smtp_password,
      }
    };
    super(smtpConfig);
  }
}

module.exports = SesProvider;
