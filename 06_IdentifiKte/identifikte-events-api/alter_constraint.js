require('dotenv').config();
const {pool} = require('./src/config/database');
(async () => {
  try {
    await pool.query('ALTER TABLE staff DROP CONSTRAINT staff_role_check');
    await pool.query("ALTER TABLE staff ADD CONSTRAINT staff_role_check CHECK (role IN ('coordinator', 'checker', 'lead', 'kiosk'))");
    console.log("Constraint updated successfully");
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
})();
