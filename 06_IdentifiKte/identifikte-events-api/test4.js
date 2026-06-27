const db = require('./src/config/database');
(async () => {
  try {
    const res = await db.query(`
      SELECT
        e.id, e.name, e.slug, e.status, e.start_date, e.end_date, e.location, e.settings, e.registration_form_schema, e.created_at,
        u.id AS admin_id, u.full_name AS admin_name, u.email AS admin_email,
        (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS total_registrations,
        (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.payment_status = 'paid') AS total_paid,
        (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.checked_in = true) AS total_checkin,
        (SELECT COALESCE(SUM(r.ticket_price), 0) FROM registrations r WHERE r.event_id = e.id AND r.payment_status = 'paid') AS revenue
       FROM events e
       JOIN users u ON e.admin_id = u.id
       ORDER BY e.created_at DESC
       LIMIT 10 OFFSET 0
    `);
    console.log('Success:', res.rows.length);
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    process.exit(0);
  }
})();
