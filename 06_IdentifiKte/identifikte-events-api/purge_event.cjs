require('dotenv').config();
const db = require('./src/config/database');

async function purgeEvent(eventId) {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    
    console.log(`Starting purge for event: ${eventId}`);
    
    // Get registrations
    const regResult = await client.query('SELECT id FROM registrations_base WHERE event_id = $1', [eventId]);
    const regIds = regResult.rows.map(r => r.id);
    console.log(`Found ${regIds.length} registrations to delete.`);
        if (regIds.length > 0) {
        const r = await client.query('DELETE FROM registrations_base WHERE event_id = $1', [eventId]);
        console.log(`Deleted ${r.rowCount} registrations.`);
      }
    
    // reset event metrics
    const ev = await client.query('UPDATE events_base SET occupied_spots = 0 WHERE id = $1 RETURNING *', [eventId]);
    console.log(`Reset occupied_spots for event ${eventId}.`);
    
    await client.query('COMMIT');
    console.log('Purge completed successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error during purge, rolled back:', err);
  } finally {
    client.release();
    process.exit(0);
  }
}

const eventIdToPurge = '809c4090-2717-4923-9738-53eb3050f830';
purgeEvent(eventIdToPurge);
