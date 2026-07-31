require('dotenv').config();
const db = require('../src/config/database');
const { decrypt } = require('../src/services/cryptoService');

const main = async () => {
  try {
    const res = await db.query(`SELECT id, name, email_settings FROM organizations WHERE name = 'La Lujaneta'`);
    if (res.rows.length === 0) {
      console.log('Org not found');
      process.exit(1);
    }
    
    const org = res.rows[0];
    console.log('--- Raw DB Output ---');
    console.log(JSON.stringify(org.email_settings, null, 2));
    
    if (org.email_settings?.credentials?.encrypted) {
      try {
        const decrypted = decrypt(org.email_settings.credentials.encrypted);
        console.log('\n--- Decrypted Credentials ---');
        console.log(decrypted);
      } catch (e) {
        console.log('\n--- Decryption FAILED ---');
        console.log(e.message);
      }
    } else {
       console.log('\n--- No Encrypted Credentials Found ---');
    }
  } catch (error) {
    console.error(error);
  } finally {
    process.exit(0);
  }
};

main();
