require('dotenv').config();
const db = require('../src/config/database');
const { sanitizeCredentialMetadata } = require('../src/services/emailCredentialStorage');

const main = async () => {
  try {
    const res = await db.query(`SELECT id, name, email_settings FROM organizations WHERE name = 'La Lujaneta'`);
    if (res.rows.length === 0) {
      console.log('Org not found');
      process.exit(1);
    }
    
    const org = res.rows[0];
    console.log(JSON.stringify({
      organizationId: org.id,
      credentials: sanitizeCredentialMetadata(org.email_settings?.credentials),
    }, null, 2));
  } catch (error) {
    console.error(error);
  } finally {
    process.exit(0);
  }
};

main();
