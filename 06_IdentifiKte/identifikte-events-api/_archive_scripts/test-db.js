require('dotenv').config();
const db = require('./src/config/database');

async function checkSchema() {
  const result = await db.query("SELECT column_name, is_nullable FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'organization_id'");
  console.log(result.rows);
  process.exit(0);
}

checkSchema().catch(console.error);
