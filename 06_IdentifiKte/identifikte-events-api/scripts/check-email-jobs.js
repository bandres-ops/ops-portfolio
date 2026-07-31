require('dotenv').config();
const db = require('../src/config/database');

const main = async () => {
  try {
    const res = await db.query(`
      SELECT id, status, attempts, last_error, created_at, available_at 
      FROM email_jobs 
      ORDER BY created_at DESC 
      LIMIT 10
    `);
    if (res.rowCount === 0) {
      console.log('No hay trabajos en la cola de correos.');
    } else {
      console.table(res.rows);
    }
  } catch (error) {
    console.error('Error:', error);
  }
};

main().then(() => process.exit(0)).catch(console.error);
