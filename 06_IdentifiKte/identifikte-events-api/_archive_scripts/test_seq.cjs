const { Pool } = require('pg');
const { calculateRegistrationTotal, validateRegistrationSubmission, normalizeRegistrationFormSchema } = require('./src/services/registrationFormSchema.js');
const pool = new Pool({ connectionString: 'postgres://postgres:postgres@localhost:5432/identifikte' });
pool.query("SELECT registration_form_schema FROM events WHERE id = '521dba63-ae80-428b-9b04-0cf96889d041'")
.then(r => {
  const schemaInput = r.rows[0].registration_form_schema;
  const normalizedSchema = normalizeRegistrationFormSchema(schemaInput);
  const reqBody = {
    full_name: "Test", email: "test@test.com", phone: "123", ticket_type: "",
    additional_data: { "text_ffd73ce2": "si_vuelvo_con_ustedes" }
  };
  const { coreValues, additionalData } = validateRegistrationSubmission(normalizedSchema, reqBody);
  const combinedValidData = { ...coreValues, ...additionalData };
  const dynamicTotal = calculateRegistrationTotal(normalizedSchema, combinedValidData);
  console.log("dynamicTotal:", dynamicTotal);
})
.catch(console.error)
.finally(() => pool.end());
