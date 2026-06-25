require('dotenv').config();
const db = require('../src/config/database');

async function main() {
  try {
    console.log("Checking tables...");
    const tables = await db.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema='public'
    `);
    console.log("Tables found:", tables.rows.map(r => r.table_name));

    console.log("\nUsers in database:");
    const users = await db.query(`SELECT id, email, full_name, role, status FROM users`);
    console.table(users.rows);

    console.log("\nColumns in 'events' table:");
    const eventCols = await db.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'events'
    `);
    console.table(eventCols.rows);

    console.log("\nEvents in database:");
    const events = await db.query(`SELECT * FROM events LIMIT 5`);
    console.table(events.rows);

    console.log("\nColumns in 'registrations' table:");
    const regCols = await db.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'registrations'
    `);
    console.table(regCols.rows);

    console.log("\nRegistrations in database:");
    const regs = await db.query(`SELECT * FROM registrations LIMIT 5`);
    console.table(regs.rows);

  } catch (err) {
    console.error("Error inspecting database:", err);
  } finally {
    await db.pool.end();
  }
}

main();
