const db = require('./src/config/database');
const bcrypt = require('bcryptjs');

async function createDevUser() {
  try {
    const hash = await bcrypt.hash('Arcpillo#', 10);
    
    await db.query(
      `INSERT INTO users (email, password_hash, role, organization_id, full_name, status) VALUES ($1, $2, 'superadmin', $3, 'Drex Krutt', 'active')`,
      ['drex@krutt.org', hash, '00000000-0000-0000-0000-000000000001']
    );
    console.log('Dev user drex@krutt.org created successfully.');
  } catch (err) {
    console.error(err);
  } finally {
    process.exit(0);
  }
}
createDevUser();
