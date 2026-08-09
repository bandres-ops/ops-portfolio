require('dotenv').config({ path: './identifikte-events-api/.env' });
const db = require('./identifikte-events-api/src/config/database');
async function run() {
  const result = await db.query('SELECT id, email, role FROM users');
  console.log(result.rows);
  process.exit(0);
}
run();
