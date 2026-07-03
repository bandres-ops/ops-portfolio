require('dotenv').config();
const db = require('../src/config/database');
const { hashPassword } = require('../src/controllers/authController');

const main = async () => {
  const email = 'administracion@lalujaneta.com';
  const password = 'Password123!';
  const passwordHash = await hashPassword(password);

  await db.query(`
    INSERT INTO users (email, password_hash, full_name, role, status, organization_id)
    VALUES ($1, $2, $3, 'owner', 'active', '00000000-0000-0000-0000-000000000001')
    ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
  `, [email, passwordHash, 'Administracion La Lujaneta']);

  console.log('User restored successfully. Email:', email, 'Password:', password);
};

main().then(() => process.exit(0)).catch(console.error);
