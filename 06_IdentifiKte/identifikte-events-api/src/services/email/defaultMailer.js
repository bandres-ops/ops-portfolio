const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, RESEND_API_KEY } = require('../../config/env');
const db = require('../../config/database');
const { decrypt } = require('../cryptoService');

const getMailerConfig = async () => {
  // Check DB First
  try {
    const res = await db.query(`SELECT value FROM system_settings WHERE key = 'global_email'`);
    if (res.rows.length > 0) {
      const val = res.rows[0].value;
      if (val.enabled && val.credentials) {
        let creds = val.credentials;
        if (creds.encrypted) {
           creds = JSON.parse(decrypt(creds.encrypted));
        }
        return {
          provider: val.provider || 'smtp',
          from_email: val.from_email,
          credentials: creds
        };
      }
    }
  } catch (err) {
    console.error('Failed to read global_email from DB, falling back to ENV', err);
  }

  // Fallback to ENV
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
