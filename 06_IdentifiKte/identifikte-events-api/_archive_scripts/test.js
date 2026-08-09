const db = require('./src/config/database');
(async () => {
  try {
    const res = await db.query(`
      SELECT
        e.id AS event_id,
        e.name AS event_name,
        e.status AS event_status,
        COUNT(r.id) AS total
      FROM events e
      LEFT JOIN registrations r ON r.event_id = e.id
      GROUP BY e.id, e.name, e.status
      LIMIT 1
    `);
    console.log('Success:', res.rows);
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    process.exit(0);
  }
})();
