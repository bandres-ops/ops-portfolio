const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, RESEND_API_KEY } = require('../../config/env');

const getMailerConfig = () => {
  if (RESEND_API_KEY) {
    return {
      provider: 'resend',
      from_email: SMTP_FROM || 'IdentifiKte <onboarding@resend.dev>',
      credentials: {
        api_key: RESEND_API_KEY
      }
    };
  }

  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS || !SMTP_FROM) {
    return null;
  }

  return {
    provider: 'smtp',
    from_email: SMTP_FROM,
    credentials: {
      host: SMTP_HOST,
      port: Number(SMTP_PORT),
      user: SMTP_USER,
      pass: SMTP_PASS,
    }
  };
};

module.exports = {
  getMailerConfig,
};
