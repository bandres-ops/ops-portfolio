require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function run() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const eventRes = await client.query("SELECT id FROM events_base WHERE slug = 'evento-de-mentira-carga'");
    if (eventRes.rows.length > 0) {
      const eventId = eventRes.rows[0].id;
      // Delete registrations
      await client.query("DELETE FROM registrations WHERE event_id = $1", [eventId]);
      // Delete event attendees
      // await client.query("DELETE FROM event_attendees WHERE event_id = $1", [eventId]);
      // Delete email jobs related to this event
      // We don't have event_id in email_jobs, but we can ignore it or delete by payload
      await client.query("DELETE FROM email_jobs WHERE payload->'event'->>'id' = $1", [eventId]);
      
      // Finally, delete the event
      await client.query("DELETE FROM events_base WHERE id = $1", [eventId]);
      
      console.log('Fake event and all its data deleted successfully.');
    } else {
      console.log('Fake event not found.');
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error deleting event:', err);
  } finally {
    client.release();
    pool.end();
  }
}
run();
