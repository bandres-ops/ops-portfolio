require('dotenv').config();
const db = require('../src/config/database');
const bcrypt = require('bcryptjs');

async function run() {
  try {
    const email = 'drex@krutt.org';
    const rawPass = 'Arepill0#';
    const hash = await bcrypt.hash(rawPass, 12);
    
    // Bypass RLS just in case
    await db.pool.query("SET search_path TO public");
    await db.pool.query("SET app.current_tenant = '00000000-0000-0000-0000-000000000001'");
    await db.pool.query("SET app.bypass_rls = 'on'");

    // Make sure access_scope column exists? 
    // Wait, let's just update password_hash, role, and status.
    const result = await db.pool.query(
      "UPDATE users SET password_hash = $1, role = 'superadmin', status = 'active' WHERE email = $2 RETURNING *",
      [hash, email]
    );

    if (result.rows.length === 0) {
      console.log('User not found. Creating user...');
      const insertResult = await db.pool.query(
        "INSERT INTO users (email, password_hash, full_name, role, status, organization_id) VALUES ($1, $2, 'Drex', 'superadmin', 'active', '00000000-0000-0000-0000-000000000001') RETURNING *",
        [email, hash]
      );
      console.log('Created:', insertResult.rows[0].email);
    } else {
      console.log('Updated:', result.rows[0].email);
    }
  } catch (err) {
    console.error(err);
  } finally {
    process.exit(0);
  }
}
run();
