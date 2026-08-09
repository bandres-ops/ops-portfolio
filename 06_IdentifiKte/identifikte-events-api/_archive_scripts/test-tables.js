require('dotenv').config();
const db = require('./src/config/database');

async function getPayments() {
  const result = await db.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'payments'");
  console.log(result.rows.map(r => r.column_name));
  process.exit(0);
}
getPayments().catch(console.error);
