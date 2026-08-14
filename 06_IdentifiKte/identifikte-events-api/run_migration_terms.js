require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function run() {
  try {
    const sql = fs.readFileSync('C:\\Users\\guzzz\\.gemini\\antigravity-ide\\brain\\413cfa1e-7666-4370-ac59-70c9a03351bd\\scratch\\migration_terms.sql', 'utf8');
    await pool.query(sql);
    console.log("Migration successful");
  } catch (err) {
    console.error("Migration failed:", err);
  } finally {
    process.exit(0);
  }
}
run();
