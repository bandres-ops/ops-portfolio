require('dotenv').config();
const db = require('../src/config/database');
const { sanitizeCredentialMetadata } = require('../src/services/emailCredentialStorage');

const main = async () => {
  try {
    const res = await db.query(`SELECT id, name, email_settings FROM organizations WHERE name = 'La Lujaneta'`);
    const settings = res.rows[0]?.email_settings;
    console.log(JSON.stringify({ credentials: sanitizeCredentialMetadata(settings?.credentials) }, null, 2));
  } catch (error) {
    console.error('DB Error:', error);
  }
};

main().then(() => process.exit(0)).catch(console.error);
