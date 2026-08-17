import pkg from 'pg';
const { Client } = pkg;
import dotenv from 'dotenv';
dotenv.config();

const client = new Client({
  connectionString: process.env.DATABASE_URL
});

async function main() {
  await client.connect();
  
  // Find the organization ID for "La Lujaneta Team"
  const orgRes = await client.query(`SELECT id FROM organizations WHERE name ILIKE '%Lujaneta%'`);
  if (orgRes.rows.length === 0) {
    console.log("Organization not found.");
    await client.end();
    return;
  }
  const orgId = orgRes.rows[0].id;
  console.log("Org ID:", orgId);

  // Find the event ID for "prueba 1"
  const eventRes = await client.query(`SELECT id, name FROM events WHERE organization_id = $1`, [orgId]);
  console.log("Events for org:", eventRes.rows);

  await client.end();
}

main().catch(console.error);
