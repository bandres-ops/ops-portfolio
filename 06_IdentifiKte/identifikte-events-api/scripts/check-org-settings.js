require('dotenv').config();
const db = require('../src/config/database');
const { classifyCredentialStorage } = require('../src/services/emailCredentialStorage');

const main = async () => {
  try {
    const res = await db.query(`SELECT id, email_settings FROM organizations`);
    const summary = res.rows.reduce((result, row) => {
      const status = classifyCredentialStorage(row.email_settings?.credentials);
      result[status] = (result[status] || 0) + 1;
      return result;
    }, {});
    console.log(JSON.stringify({ organizations: res.rows.length, credentialStorage: summary }, null, 2));
  } catch (error) {
    console.error('Error:', error);
  }
};

main().then(() => process.exit(0)).catch(console.error);
