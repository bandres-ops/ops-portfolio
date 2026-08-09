const db = require('./src/config/database');
(async () => {
  try {
    const res = await db.query(`SELECT
        e.id AS event_id,
        e.name AS event_name,
        e.status AS event_status,
        COUNT(r.id) AS total,
        COUNT(r.id) FILTER (WHERE r.payment_status = 'paid') AS paid,
        COUNT(r.id) FILTER (WHERE r.payment_status = 'pending') AS pending,
        COUNT(r.id) FILTER (WHERE r.payment_status = 'failed') AS failed,
        COUNT(r.id) FILTER (WHERE r.checked_in = true) AS checked_in
       FROM events e
       LEFT JOIN registrations r ON r.event_id = e.id
       WHERE e.id = '9f7390ee-877a-4a4e-aab1-f0318163a293'
       GROUP BY e.id, e.name, e.status`);
    console.log('Success:', res.rows);
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    process.exit(0);
  }
})();
