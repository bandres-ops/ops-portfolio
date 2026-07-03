const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { encrypt, decrypt } = require('../services/cryptoService');

const getSettings = async (req, res, next) => {
  try {
    const result = await db.query(`SELECT key, value FROM system_settings`);
    const settings = {};
    
    result.rows.forEach(row => {
      let val = row.value;
      
      // Mask sensitive data
      if (row.key === 'global_email' && val.credentials?.pass) {
        val.credentials.pass = '********';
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
    const updates = req.body; // e.g. { global_email: {...}, global_billing: {...} }

    // Retrieve current settings to preserve passwords if masked ones are sent
    const currentRes = await client.query(`SELECT key, value FROM system_settings`);
    const current = {};
    currentRes.rows.forEach(r => current[r.key] = r.value);

    if (updates.global_email) {
      let emailVal = updates.global_email;
      if (emailVal.credentials?.pass === '********') {
        emailVal.credentials.pass = current.global_email?.credentials?.pass;
      }
      // If we wanted to encrypt, we could encrypt the pass here, but we'll store it as plain JSON or encrypt the whole credential block if required by emailTransport.
      // Currently emailTransport.js decrypts `credentials` block for orgs. For system config, we will decrypt it in defaultMailer if we encrypt it here.
      // To keep it simple and consistent with how env vars are stored, we will store them unencrypted in the JSONB, just like we would in .env, BUT since it's DB we should encrypt the password.
      if (emailVal.credentials?.pass && emailVal.credentials.pass !== current.global_email?.credentials?.pass) {
         // encrypt just the password if we want, or leave as is. Let's just encrypt the whole credential block like orgs do.
         const credStr = JSON.stringify(emailVal.credentials);
         emailVal.credentials = { encrypted: encrypt(credStr) };
      } else if (emailVal.credentials?.pass === '********' || !emailVal.credentials?.pass) {
         emailVal.credentials = current.global_email?.credentials;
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
