require('dotenv').config();
const db = require('../src/config/database');
const { decrypt } = require('../src/services/cryptoService');

const main = async () => {
  try {
    const res = await db.query(`SELECT id, name, email_settings FROM organizations WHERE name = 'La Lujaneta'`);
    const settings = res.rows[0]?.email_settings;
    console.log('Raw DB settings:', JSON.stringify(settings, null, 2));

    if (settings?.credentials?.encrypted) {
      console.log('Attempting decryption...');
      try {
        const decryptedStr = decrypt(settings.credentials.encrypted);
        console.log('Decrypted string:', decryptedStr);
        console.log('Parsed JSON:', JSON.parse(decryptedStr));
      } catch (err) {
        console.error('Decryption failed! Error:', err.message);
      }
    }
  } catch (error) {
    console.error('DB Error:', error);
  }
};

main().then(() => process.exit(0)).catch(console.error);
