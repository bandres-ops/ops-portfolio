require('dotenv').config({ path: './identifikte-events-api/.env' });
const db = require('./identifikte-events-api/src/config/database');
async function check() {
  try {
    const res = await db.query('SELECT id, email, role, status FROM users');
    console.log("All users:", res.rows);
  } catch(e) {
    console.error(e);
  } finally {
    process.exit(0);
  }
}
check();
