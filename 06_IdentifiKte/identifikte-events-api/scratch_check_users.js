// Must import env.js first to load dotenv
require('./src/config/env');
const db = require('./src/config/database');

async function check() {
  try {
    // Check all tables
    const tables = await db.query(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename"
    );
    console.log('Tables:', tables.rows.map(r => r.tablename).join(', '));

    // Count users
    const users = await db.query("SELECT COUNT(*) as count FROM users");
    console.log('Users count:', users.rows[0].count);

    // Count attendees
    const attendees = await db.query("SELECT COUNT(*) as count FROM attendees");
    console.log('Attendees count:', attendees.rows[0].count);

    // Check organizations
    const orgs = await db.query("SELECT COUNT(*) as count FROM organizations");
    console.log('Organizations count:', orgs.rows[0].count);

    // Check events
    const events = await db.query("SELECT COUNT(*) as count FROM events");
    console.log('Events count:', events.rows[0].count);

    console.log('\nDB URL prefix:', process.env.DATABASE_URL?.substring(0, 40) + '...');
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    db.pool.end();
  }
}

check();
