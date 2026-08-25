const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const {
  CREDENTIAL_STORAGE_STATUS,
  classifyCredentialStorage,
  decryptStoredCredentials,
  encryptCredentials,
  readLegacyCredentialsForMigration,
  sanitizeCredentialMetadata,
} = require('../services/emailCredentialStorage');

const getSettings = async (req, res, next) => {
  try {
    const result = await db.query(`SELECT key, value FROM system_settings`);
    const settings = {};
    
    result.rows.forEach(row => {
      let val = row.value;
      
      // Mask sensitive data and decrypt if necessary
      if (row.key === 'global_email' && val.credentials) {
        val.credentials = sanitizeCredentialMetadata(val.credentials);
      }
      if (row.key === 'global_billing' && val.mercadopago_token) {
        val.mercadopago_token = '********';
      }
      
      settings[row.key] = val;
    });

    res.json({
      success: true,
      data: settings
    });
  } catch (err) {
    next(err);
  }
};

const updateSettings = async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const updates = req.body;

    const currentRes = await client.query(`SELECT key, value FROM system_settings`);
    const current = {};
    currentRes.rows.forEach(r => current[r.key] = r.value);

    if (updates.global_email) {
      let emailVal = updates.global_email;
      let currentEmail = current.global_email || {};
      let currentCreds = currentEmail.credentials || {};
      const currentStorageStatus = classifyCredentialStorage(currentCreds);
      let currentPass = '';
      if (currentStorageStatus === CREDENTIAL_STORAGE_STATUS.ENCRYPTED) {
        currentPass = decryptStoredCredentials(currentCreds)?.pass || '';
      } else if (currentStorageStatus === CREDENTIAL_STORAGE_STATUS.LEGACY_PLAINTEXT) {
        currentPass = readLegacyCredentialsForMigration(currentCreds)?.pass || '';
      }

      // Ignore any password submitted via this endpoint for security reasons.
      // Secrets must be managed via ENV or a separate secure interface.
      if (emailVal.credentials) {
        if (currentStorageStatus === CREDENTIAL_STORAGE_STATUS.LEGACY_PLAINTEXT
          && !emailVal.credentials.pass) {
          throw new AppError(
            'Las credenciales globales históricas requieren una contraseña nueva para migrarse de forma segura',
            503,
            'EMAIL_CREDENTIALS_MIGRATION_REQUIRED'
          );
        }
        emailVal.credentials.pass = currentPass || '';
      }
      
      // Always re-encrypt the credentials object before saving
      if (emailVal.credentials && (emailVal.credentials.host || emailVal.credentials.user)) {
         emailVal.credentials = encryptCredentials(emailVal.credentials);
      }
      
      await client.query(
        `UPDATE system_settings SET value = $1, updated_at = NOW() WHERE key = 'global_email'`,
        [emailVal]
      );
    }

    if (updates.global_billing) {
      let billVal = updates.global_billing;
      // Ignore any token submitted via this endpoint for security reasons.
      billVal.mercadopago_token = current.global_billing?.mercadopago_token || '';
      
      await client.query(
        `UPDATE system_settings SET value = $1, updated_at = NOW() WHERE key = 'global_billing'`,
        [billVal]
      );
    }

    await client.query('COMMIT');
    res.json({
      success: true,
      message: 'Configuración actualizada exitosamente'
    });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
};

module.exports = {
  getSettings,
  updateSettings
};
