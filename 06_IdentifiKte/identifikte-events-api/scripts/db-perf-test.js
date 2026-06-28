require('dotenv').config();
const db = require('../src/config/database');

async function testPerf() {
  const client = await db.pool.connect();
  try {
    const q1 = await client.query("EXPLAIN ANALYZE SELECT * FROM registrations_base WHERE event_id = '213c49a3-5c02-45e3-bba2-581dce2a5146' ORDER BY created_at DESC LIMIT 50;");
    console.log("=== Q1: Registrations Pagination ===");
    console.log(q1.rows.map(r => r['QUERY PLAN']).join('\n'));

    const q2 = await client.query("EXPLAIN ANALYZE SELECT * FROM staff WHERE event_id = '213c49a3-5c02-45e3-bba2-581dce2a5146';");
    console.log("\n=== Q2: Staff by Event ===");
    console.log(q2.rows.map(r => r['QUERY PLAN']).join('\n'));

    const q3 = await client.query("EXPLAIN ANALYZE SELECT * FROM scans WHERE event_id = '213c49a3-5c02-45e3-bba2-581dce2a5146';");
    console.log("\n=== Q3: Scans by Event ===");
    console.log(q3.rows.map(r => r['QUERY PLAN']).join('\n'));

    const q4 = await client.query("EXPLAIN ANALYZE SELECT * FROM scans WHERE registration_id = '213c49a3-5c02-45e3-bba2-581dce2a5146';");
    console.log("\n=== Q4: Scans by Registration ===");
    console.log(q4.rows.map(r => r['QUERY PLAN']).join('\n'));
    
    const indexes = await client.query("SELECT tablename, indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename IN ('staff', 'scans', 'events_base', 'users');");
    console.log("\n=== INDEXES ON CORE TABLES ===");
    console.log(indexes.rows);

  } catch (e) {
    console.error(e);
  } finally {
    client.release();
    db.pool.end();
  }
}
testPerf();
