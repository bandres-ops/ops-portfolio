require('dotenv').config();
const { pool } = require('./src/config/database');
(async () => {
  try {
    const orgs = await pool.query('SELECT * FROM organizations WHERE id NOT IN (SELECT organization_id FROM subscriptions)');
    for (const org of orgs.rows) {
      if (org.active_plan_id) {
        await pool.query(
          `INSERT INTO subscriptions (organization_id, plan_id, status, current_period_start, current_period_end)
           VALUES ($1, $2, 'active', NOW(), NOW() + INTERVAL '1 month')`,
          [org.id, org.active_plan_id]
        );
        console.log('Suscripción creada para', org.name);
      }
    }
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
})();
