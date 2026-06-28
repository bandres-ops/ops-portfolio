const { Pool } = require('pg');

const pool = new Pool({
  connectionString: 'postgresql://postgres:Arepill0vvv8125@localhost:5432/identifikte',
});

async function run() {
  try {
    console.log("=== EXISTING INDEXES ===");
    const indexes = await pool.query(`
      SELECT
        schemaname,
        tablename,
        indexname,
        indexdef
      FROM
        pg_indexes
      WHERE
        schemaname = 'public'
      ORDER BY
        tablename, indexname;
    `);
    console.table(indexes.rows);

    console.log("=== TABLE SIZES & STATS ===");
    const stats = await pool.query(`
      SELECT relname AS table, n_live_tup AS rows, n_dead_tup AS dead_rows, last_vacuum, last_autovacuum, last_analyze, last_autoanalyze
      FROM pg_stat_user_tables;
    `);
    console.table(stats.rows);

    console.log("=== FOREIGN KEYS WITHOUT INDEXES ===");
    const fks = await pool.query(`
      SELECT
        c.conrelid::regclass AS table_name,
        c.conname AS constraint_name,
        a.attname AS column_name
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
      WHERE c.contype = 'f'
      AND NOT EXISTS (
        SELECT 1
        FROM pg_index i
        WHERE i.indrelid = c.conrelid
        AND a.attnum = ANY(i.indkey)
      );
    `);
    console.table(fks.rows);

    console.log("=== EXPLAIN ANALYZE: SCAN REGISTRATION ===");
    // First, let's insert a fake event & registration to explain
    await pool.query('BEGIN');
    const evt = await pool.query(`INSERT INTO events_base (admin_id, name, slug) VALUES ('a1b2c3d4-e5f6-7890-1234-56789abcdef0', 'Test', 'test') RETURNING id`);
    const evtId = evt.rows[0].id;
    const reg = await pool.query(`INSERT INTO registrations (event_id, full_name, email, qr_code, payment_status) VALUES ($1, 'A', 'a@a.com', 'qr123', 'paid') RETURNING id`, [evtId]);
    
    const explain1 = await pool.query(`EXPLAIN ANALYZE UPDATE registrations SET checked_in = TRUE WHERE event_id = $1 AND qr_code = 'qr123' AND payment_status = 'paid' AND checked_in = FALSE`, [evtId]);
    console.log(explain1.rows.map(r => r['QUERY PLAN']).join('\\n'));
    await pool.query('ROLLBACK');

  } catch (err) {
    console.error(err);
  } finally {
    pool.end();
  }
}

run();
