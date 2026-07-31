require('dotenv').config();
const db = require('../src/config/database');

const main = async () => {
  try {
    const res = await db.query(`SELECT id, email_settings FROM organizations WHERE name = 'La Lujaneta'`);
    if (res.rows.length > 0) {
      let settings = res.rows[0].email_settings;
      if (settings && settings.domain_verification) {
        settings.domain_verification.status = 'verified';
        settings.domain_verification.dkim_verified = true;
        settings.domain_verification.spf_verified = true;
        
        await db.query(`UPDATE organizations SET email_settings = $1 WHERE id = $2`, [settings, res.rows[0].id]);
        console.log('Dominio de La Lujaneta verificado forzosamente en DB.');
      }
    }
  } catch (error) {
    console.error('Error:', error);
  }
};

main().then(() => process.exit(0)).catch(console.error);
