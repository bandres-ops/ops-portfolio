const { Pool } = require('pg');
const { calculateRegistrationTotal } = require('./src/services/registrationFormSchema.js');
const pool = new Pool({ connectionString: 'postgres://postgres:postgres@localhost:5432/identifikte' });
pool.query("SELECT registration_form_schema FROM events WHERE id = '521dba63-ae80-428b-9b04-0cf96889d041'")
.then(r => {
  const schema = r.rows[0].registration_form_schema;
  const body = {
    additional_data: {
      "text_ffd73ce2": "si_vuelvo_con_ustedes"
    }
  };
  const total = calculateRegistrationTotal(schema, body);
  console.log("Calculated total:", total);
})
.catch(console.error)
.finally(() => pool.end());
