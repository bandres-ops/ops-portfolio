const fs = require('fs');
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

async function main() {
  try {
    const eventsRes = await pool.query(`
      SELECT column_name, data_type, column_default, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'events_base'
      ORDER BY ordinal_position;
    `);
    
    const regsRes = await pool.query(`
      SELECT column_name, data_type, column_default, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'registrations_base'
      ORDER BY ordinal_position;
    `);
    
    console.log("EVENTS_BASE SCHEMA:");
    console.table(eventsRes.rows);
    
    console.log("\nREGISTRATIONS_BASE SCHEMA:");
    console.table(regsRes.rows);
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
}

main();
