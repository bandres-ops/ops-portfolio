const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { encrypt, decrypt } = require('../services/cryptoService');

const getSettings = async (req, res, next) => {
  try {
    const result = await db.query(`SELECT key, value FROM system_settings`);
    const settings = {};
    
    result.rows.forEach(row => {
      let val = row.value;
      
      // Mask sensitive data and decrypt if necessary
      if (row.key === 'global_email' && val.credentials) {
        if (val.credentials.encrypted) {
          try {
            const decrypted = JSON.parse(decrypt(val.credentials.encrypted));
            val.credentials = decrypted;
          } catch (e) {
            console.error('Failed to decrypt global_email for frontend', e);
            val.credentials = {};
          }
        }
        if (val.credentials.pass) {
          val.credentials.pass = '********';
        }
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
      let currentPass = currentCreds.pass;
      
      // Decrypt current credentials if they are encrypted
      if (currentCreds.encrypted) {
        try {
          const decrypted = JSON.parse(decrypt(currentCreds.encrypted));
          currentPass = decrypted.pass;
        } catch (e) {
          console.error('Failed to decrypt current global_email for update', e);
        }
      }

      // Restore password if masked
      if (emailVal.credentials && emailVal.credentials.pass === '********') {
        emailVal.credentials.pass = currentPass || '';
      }
      
      // Always re-encrypt the credentials object before saving
      if (emailVal.credentials && (emailVal.credentials.host || emailVal.credentials.user)) {
         const credStr = JSON.stringify(emailVal.credentials);
         emailVal.credentials = { encrypted: encrypt(credStr) };
      }
      
      await client.query(
        `UPDATE system_settings SET value = $1, updated_at = NOW() WHERE key = 'global_email'`,
        [emailVal]
      );
    }

    if (updates.global_billing) {
      let billVal = updates.global_billing;
      if (billVal.mercadopago_token === '********') {
        billVal.mercadopago_token = current.global_billing?.mercadopago_token;
      } else if (billVal.mercadopago_token) {
        billVal.mercadopago_token = encrypt(billVal.mercadopago_token);
      }
      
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
