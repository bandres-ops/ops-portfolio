const { Client } = require('pg');

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required; no database credentials are embedded in this script.');

const run = async () => {
  const client = new Client(process.env.DATABASE_URL);
  await client.connect();
  
  const res = await client.query(`SELECT id, registration_form_schema FROM events WHERE slug LIKE '%peregri%'`);
  if (res.rows.length === 0) {
    console.log("No events found");
    return;
  }
  
  for (const row of res.rows) {
    let schema = row.registration_form_schema;
    if (typeof schema === 'string') schema = JSON.parse(schema);
    
    let changed = false;
    const seenKeys = new Set();
    
    for (const section of schema.sections || []) {
      for (const field of section.fields || []) {
        if (!field.key) continue;
        
        if (seenKeys.has(field.key)) {
          const oldKey = field.key;
          field.key = `${field.key}_fix_${Math.floor(Math.random() * 1000)}`;
          console.log(`Fixed duplicate key ${oldKey} -> ${field.key} in event ${row.id}`);
          changed = true;
        }
        seenKeys.add(field.key);
      }
    }
    
    if (changed) {
      await client.query(
        `UPDATE events SET registration_form_schema = $1 WHERE id = $2`,
        [JSON.stringify(schema), row.id]
      );
      console.log(`Updated schema for event ${row.id}`);
    }
  }
  
  await client.end();
};

run().catch(console.error);
