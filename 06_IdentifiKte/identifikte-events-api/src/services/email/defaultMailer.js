const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, RESEND_API_KEY } = require('../../config/env');
const db = require('../../config/database');
const { logger } = require('../../config/logger');
const {
  classifyCredentialStorage,
  decryptStoredCredentials,
  CREDENTIAL_STORAGE_STATUS,
  EmailCredentialStorageError,
} = require('../emailCredentialStorage');

const getMailerConfig = async () => {
  // A deployment-level Resend key is the platform sender. It must take
  // precedence over a legacy global configuration stored in the database:
  // otherwise rotating RESEND_API_KEY in the hosting provider has no effect
  // and jobs are dispatched through stale SMTP/API credentials.
  if (RESEND_API_KEY) {
    return {
      provider: 'resend',
      from_email: SMTP_FROM || 'IdentifiKte <hola@identifikte.app>',
      credentials: {
        api_key: RESEND_API_KEY
      }
    };
  }

  // Fallback to the database configuration only when no platform Resend key
  // has been configured.
  try {
    const res = await db.query(`SELECT value FROM system_settings WHERE key = 'global_email'`);
    if (res.rows.length > 0) {
      const val = res.rows[0].value;
      if (val.enabled && val.credentials) {
        const storageStatus = classifyCredentialStorage(val.credentials);
        if (storageStatus === CREDENTIAL_STORAGE_STATUS.LEGACY_PLAINTEXT) {
          throw new EmailCredentialStorageError(
            'Global email credentials require secure migration',
            'EMAIL_CREDENTIALS_MIGRATION_REQUIRED'
          );
        }
        const creds = decryptStoredCredentials(val.credentials);
        return {
          provider: val.provider || 'smtp',
          from_email: val.from_email,
          credentials: creds
        };
      }
    }
  } catch (err) {
    if (err?.code === 'EMAIL_CREDENTIALS_MIGRATION_REQUIRED'
      || err?.code === 'EMAIL_CREDENTIALS_INVALID') {
      throw err;
    }
    logger.error({ err }, 'Failed to read global_email from DB, falling back to ENV');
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
