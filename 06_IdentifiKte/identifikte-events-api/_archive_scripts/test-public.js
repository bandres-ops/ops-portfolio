require('dotenv').config();
const { pool } = require('./src/config/database');

const run = async () => {
  const statuses = ['active', 'finished'];
  const statusPlaceholders = statuses.map((_, index) => `$${index + 2}`).join(', ');

  try {
    const result = await pool.query(
      `
      SELECT
        e.id,
        e.name,
        e.slug,
        e.description,
        e.start_date,
        e.end_date,
        e.location,
        e.settings,
        e.registration_form_schema,
        e.status,
        COALESCE(NULLIF(e.settings->>'capacity', '')::int, 0) AS capacity,
        COALESCE(NULLIF(e.settings->>'price', '')::numeric, 0) AS price,
        (SELECT COUNT(id) FROM registrations WHERE event_id = e.id AND payment_status IN ('pending', 'paid')) AS occupied_spots
      FROM events e
      WHERE e.slug = $1
        AND e.status IN (${statusPlaceholders})
      LIMIT 1
      `,
      ['prueba-mayo-26-4fd6aa', ...statuses]
    );
    console.log('Result:', result.rows);
  } catch (err) {
    console.error('ERROR:', err.message);
  } finally {
    process.exit(0);
  }
};
run();
