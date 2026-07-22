const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/identifikte' });

async function run() {
  const slug = 'peregrinacion-octubre-2026-f21943';
  const res = await pool.query('SELECT registration_form_schema FROM events WHERE slug = $1', [slug]);
  const schema = res.rows[0].registration_form_schema;
  const fields = schema.sections[0].fields;
  
  const filteredFields = fields.filter(f => f.type !== 'payment_total' && f.label !== 'Resumen de Pago');
  
  schema.sections[0].fields = filteredFields;
  
  await pool.query('UPDATE events SET registration_form_schema = $1 WHERE slug = $2', [schema, slug]);
  console.log('Removed payment_total from DB successfully');
  process.exit(0);
}

run().catch(console.error);
