import pkg from 'pg';
const { Client } = pkg;
import dotenv from 'dotenv';
dotenv.config();

const client = new Client({
  connectionString: process.env.DATABASE_URL
});

async function main() {
  await client.connect();
  
  const eventId = '13ace6b8-264a-4a93-84b2-607418d8d6a1';
  
  try {
    await client.query('BEGIN');
    
    console.log(`Starting deletion of event ${eventId}...`);
    
    // Check if event exists
    const eventCheck = await client.query('SELECT name FROM events WHERE id = $1', [eventId]);
    if (eventCheck.rows.length === 0) {
      console.log('Event not found!');
      await client.query('ROLLBACK');
      return;
    }
    console.log(`Found event: ${eventCheck.rows[0].name}`);

    // Try to rely on ON DELETE CASCADE first.
    // If there are foreign key constraints without cascade, we'll see an error and can manually delete.
    const res = await client.query('DELETE FROM events WHERE id = $1 RETURNING *', [eventId]);
    
    console.log(`Deleted ${res.rowCount} events.`);
    
    await client.query('COMMIT');
    console.log('Deletion successful and committed.');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Deletion failed, transaction rolled back.', error.message);
  } finally {
    await client.end();
  }
}

main().catch(console.error);
