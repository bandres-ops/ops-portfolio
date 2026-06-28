require('dotenv').config();
const db = require('../src/config/database');

async function check() {
  const client = await db.pool.connect();
  try {
    const res = await client.query("SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'registrations_base'::regclass;");
    console.log(res.rows);
  } finally {
    client.release();
    db.pool.end();
  }
}
check();
