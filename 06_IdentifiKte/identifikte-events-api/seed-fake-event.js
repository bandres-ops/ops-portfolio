require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function run() {
  try {
    const eventRes = await pool.query('SELECT * FROM events_base LIMIT 1');
    const existingEvent = eventRes.rows[0];
    
    // Check if the event already exists
    const eventCheck = await pool.query("SELECT id FROM events_base WHERE slug = 'evento-de-mentira-carga'");
    if (eventCheck.rows.length === 0) {
      // Exclude 'id' and 'created_at', 'updated_at' if we want defaults, or just omit 'id'
      const { id, ...eventData } = existingEvent;
      eventData.name = 'Evento de Mentira Carga';
      eventData.slug = 'evento-de-mentira-carga';
      
      const keys = Object.keys(eventData);
      const values = Object.values(eventData);
      const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
      
      await pool.query(
        `INSERT INTO events_base (${keys.join(', ')}) VALUES (${placeholders})`,
        values
      );
      console.log('Fake event inserted.');
    } else {
      console.log('Fake event already exists.');
    }
  } catch (error) {
    console.error(error);
  } finally {
    pool.end();
  }
}
run();
