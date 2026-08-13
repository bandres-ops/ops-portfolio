require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function run() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Update Starter
    await client.query(`
      UPDATE plans 
      SET 
        price = 0,
        limits = jsonb_set(
          jsonb_set(
            jsonb_set(
              jsonb_set(
                jsonb_set(limits, '{attendees}', '150'),
                '{staff}', '2'
              ),
              '{events}', '1'
            ),
            '{marketplace_fee_percent}', '8'
          ),
          '{qrs}', '150'
        )
      WHERE name = 'Starter'
    `);

    // Update Pro
    await client.query(`
      UPDATE plans 
      SET 
        price = 19.00,
        limits = jsonb_set(
          jsonb_set(
            jsonb_set(
              jsonb_set(
                jsonb_set(limits, '{attendees}', '600'),
                '{staff}', '7'
              ),
              '{events}', '3'
            ),
            '{marketplace_fee_percent}', '5'
          ),
          '{qrs}', '600'
        )
      WHERE name = 'Pro'
    `);

    // Update Business
    await client.query(`
      UPDATE plans 
      SET 
        price = 49.00,
        limits = jsonb_set(
          jsonb_set(
            jsonb_set(
              jsonb_set(
                jsonb_set(limits, '{attendees}', '1500'),
                '{staff}', '15'
              ),
              '{events}', '10'
            ),
            '{marketplace_fee_percent}', '2'
          ),
          '{qrs}', '1500'
        )
      WHERE name = 'Business'
    `);

    // Update Enterprise
    await client.query(`
      UPDATE plans 
      SET 
        price = 0, -- Will be customized per customer, but base is 0 to avoid showing standard price if queried
        limits = jsonb_set(
          jsonb_set(
            jsonb_set(
              jsonb_set(
                jsonb_set(limits, '{attendees}', '-1'),
                '{staff}', '-1'
              ),
              '{events}', '-1'
            ),
            '{marketplace_fee_percent}', '2'
          ),
          '{qrs}', '-1'
        )
      WHERE name = 'Enterprise'
    `);

    await client.query('COMMIT');
    console.log('Plans updated successfully!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Error updating plans:', err);
  } finally {
    client.release();
    pool.end();
  }
}

run();
