const { Pool } = require('pg');
const pool = new Pool({ connectionString: 'postgres://postgres:postgres@localhost:5432/identifikte' });
pool.query("SELECT registration_form_schema FROM events WHERE id = '521dba63-ae80-428b-9b04-0cf96889d041'")
.then(r => {
  const schema = r.rows[0].registration_form_schema;
  const fields = schema.sections.flatMap(s => s.fields);
  const pricedFields = fields.filter(f => f.price !== undefined || (f.options && f.options.some(o => o.price !== undefined)));
  console.log(JSON.stringify(pricedFields, null, 2));
})
.catch(console.error)
.finally(() => pool.end());
