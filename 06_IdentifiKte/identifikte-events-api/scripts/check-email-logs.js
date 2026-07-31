require('dotenv').config();
const db = require('../src/config/database');

const main = async () => {
  try {
    const res = await db.query(`SELECT id FROM organizations WHERE name = 'La Lujaneta'`);
    if (res.rows.length === 0) return;
    const orgId = res.rows[0].id;

    const logs = await db.query(
      `SELECT to_email, subject, provider, status, error_message, created_at 
       FROM email_logs 
       WHERE organization_id = $1 
       ORDER BY created_at DESC LIMIT 5`,
      [orgId]
    );

    console.log('--- Last 5 Email Logs ---');
    console.table(logs.rows);
  } catch (error) {
    console.error(error);
  } finally {
    process.exit(0);
  }
};

main();
