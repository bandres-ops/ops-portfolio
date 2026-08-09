require('dotenv').config();
const db = require('./src/config/database');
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
