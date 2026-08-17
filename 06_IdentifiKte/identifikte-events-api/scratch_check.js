const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/identifikte' });

async function checkStarterEvents() {
  const result = await pool.query(`
    SELECT o.id as org_id, o.name as org_name, e.id as event_id, e.name as event_name, e.settings->>'price' as price
    FROM organizations o
    JOIN plans p ON o.active_plan_id = p.id
    JOIN events e ON e.organization_id = o.id
    WHERE p.name = 'Starter' 
      AND (e.settings->>'price' IS NULL OR e.settings->>'price' = '0' OR e.settings->>'price' = '')
  `);
  console.log("FREE EVENTS IN STARTER:");
  console.log(JSON.stringify(result.rows, null, 2));

  const result2 = await pool.query(`
    SELECT o.id as org_id, o.name as org_name, e.id as event_id, e.name as event_name
    FROM organizations o
    JOIN plans p ON o.active_plan_id = p.id
    JOIN events e ON e.organization_id = o.id
    WHERE p.name = 'Starter' 
      AND e.registration_form_schema::text LIKE '%"type":"file"%'
  `);
  console.log("FILE UPLOADS IN STARTER:");
  console.log(JSON.stringify(result2.rows, null, 2));

  pool.end();
}
checkStarterEvents().catch(console.error);
