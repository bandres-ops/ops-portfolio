require('dotenv').config();
const db = require('../src/config/database');

const main = async () => {
  const res = await db.query(`
    SELECT to_email, subject, status, error_message, created_at 
    FROM email_logs 
    ORDER BY created_at DESC 
    LIMIT 5
  `);
  
  if (res.rowCount === 0) {
    console.log('No hay logs de correos recientes.');
  } else {
    console.table(res.rows);
  }
};

main().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
