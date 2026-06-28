require('dotenv').config();
const db = require('../src/config/database');

async function audit() {
  const client = await db.pool.connect();
  try {
    // Check tables
    const tables = await client.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
    console.log("=== TABLES ===");
    console.log(tables.rows.map(r => r.tablename));

    // Check indexes
    const indexes = await client.query(`
      SELECT
        tablename,
        indexname,
        indexdef
      FROM pg_indexes
      WHERE schemaname = 'public'
    `);
    console.log("\n=== INDEXES ===");
    console.log(indexes.rows);

    // Check foreign keys
    const fks = await client.query(`
      SELECT
        tc.table_name, 
        kcu.column_name, 
        ccu.table_name AS foreign_table_name,
        ccu.column_name AS foreign_column_name 
      FROM information_schema.table_constraints AS tc 
      JOIN information_schema.key_column_usage AS kcu
        ON tc.constraint_name = kcu.constraint_name
        AND tc.table_schema = kcu.table_schema
      JOIN information_schema.constraint_column_usage AS ccu
        ON ccu.constraint_name = tc.constraint_name
        AND ccu.table_schema = tc.table_schema
      WHERE tc.constraint_type = 'FOREIGN KEY';
    `);
    console.log("\n=== FOREIGN KEYS ===");
    console.log(fks.rows);

    // Check slow queries if pg_stat_statements is enabled
    try {
      const stats = await client.query(`
        SELECT query, calls, total_exec_time, mean_exec_time, rows
        FROM pg_stat_statements
        ORDER BY total_exec_time DESC
        LIMIT 10;
      `);
      console.log("\n=== SLOW QUERIES (pg_stat_statements) ===");
      console.log(stats.rows);
    } catch (e) {
      console.log("\n=== pg_stat_statements NOT ENABLED or ACCESS DENIED ===");
    }

  } finally {
    client.release();
    db.pool.end();
  }
}

audit().catch(console.error);
