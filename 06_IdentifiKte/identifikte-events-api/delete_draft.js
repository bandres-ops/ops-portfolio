require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function deleteDraftEvent() {
  try {
    const res = await pool.query("DELETE FROM events WHERE status = 'draft' RETURNING id, name");
    console.log("Deleted events:", res.rows);
  } catch (err) {
    console.error(err);
  } finally {
    pool.end();
  }
}
deleteDraftEvent();
