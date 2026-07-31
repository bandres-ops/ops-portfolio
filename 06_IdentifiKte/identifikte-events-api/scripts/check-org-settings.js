require('dotenv').config();
const db = require('../src/config/database');

const main = async () => {
  try {
    const res = await db.query(`SELECT id, name, email_settings FROM organizations`);
    console.dir(res.rows, { depth: null });
  } catch (error) {
    console.error('Error:', error);
  }
};

main().then(() => process.exit(0)).catch(console.error);
