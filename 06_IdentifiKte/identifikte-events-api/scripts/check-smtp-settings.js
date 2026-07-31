require('dotenv').config();
const db = require('../src/config/database');
const { getMailerConfig } = require('../src/services/email/defaultMailer');

const main = async () => {
  try {
    console.log('1. Checking system_settings for global_email...');
    const res = await db.query(`SELECT value FROM system_settings WHERE key = 'global_email'`);
    if (res.rowCount > 0) {
      console.log('Found in DB:', JSON.stringify(res.rows[0].value, null, 2));
    } else {
      console.log('No global_email found in DB.');
    }

    console.log('\n2. Testing getMailerConfig()...');
    const config = await getMailerConfig();
    console.log('Mailer config resolved to:', config ? { ...config, credentials: '***HIDDEN***' } : null);

  } catch (error) {
    console.error('Error:', error);
  }
};

main().then(() => process.exit(0)).catch(console.error);
