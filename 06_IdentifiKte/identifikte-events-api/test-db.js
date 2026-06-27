const { Pool } = require('pg');

const pool = new Pool({
  connectionString: 'postgresql://postgres:Arepill0vvv8125@localhost:5432/identifikte_test'
});

async function run() {
  try {
    const slug = 'free-event';
    const statusPlaceholders = '$2, $3, $4';
    const statuses = ['active', 'finished', 'archived'];

    const res = await pool.query(`
      SELECT 
        e.id, 
        e.name, 
        e.description, 
        e.slug, 
        e.start_date, 
        e.end_date, 
        e.location, 
        e.settings, 
        e.registration_form_schema,
        e.status,
        COALESCE(NULLIF(e.settings->>'capacity', '')::int, 0) AS capacity,
        COALESCE(NULLIF(e.settings->>'price', '')::numeric, 0) AS price,
        COUNT(r.id) FILTER (WHERE r.payment_status IN ('pending', 'paid')) AS occupied_spots
      FROM events e
      LEFT JOIN registrations r ON r.event_id = e.id
      WHERE e.slug = $1
        AND e.status IN ('active', 'finished', 'archived')
      GROUP BY e.id
      LIMIT 1
    `, [slug]);
    console.log('Success:', res.rows);
  } catch (err) {
    console.error('Error:', err);
  } finally {
    pool.end();
  }
}

run();
