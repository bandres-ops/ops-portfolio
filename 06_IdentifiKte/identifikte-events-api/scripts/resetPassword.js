require('dotenv').config();

const bcrypt = require('bcryptjs');
const db = require('../src/config/database');
const { runWithGlobalContext } = require('../src/middleware/tenantContext');

const SYSTEM_ORGANIZATION_ID = '00000000-0000-0000-0000-000000000001';

const run = async () => {
  const email = String(process.env.SUPERADMIN_BOOTSTRAP_EMAIL || '').trim().toLowerCase();
  const rawPassword = process.env.SUPERADMIN_BOOTSTRAP_PASSWORD;
  const fullName = String(process.env.SUPERADMIN_BOOTSTRAP_FULL_NAME || '').trim();

  if (!email || !rawPassword || !fullName) {
    throw new Error('Set SUPERADMIN_BOOTSTRAP_EMAIL, SUPERADMIN_BOOTSTRAP_PASSWORD, and SUPERADMIN_BOOTSTRAP_FULL_NAME.');
  }

  const passwordHash = await bcrypt.hash(rawPassword, 12);
  return runWithGlobalContext(
    { actor: { type: 'system_auth' }, reason: 'provision-superadmin-account' },
    async () => {
      const existing = await db.query(
        `UPDATE users
         SET password_hash = $1,
             role = 'superadmin',
             status = 'active',
             email_verified_at = COALESCE(email_verified_at, NOW())
         WHERE email = $2
         RETURNING id, email`,
        [passwordHash, email]
      );

      if (existing.rows[0]) return existing.rows[0];

      const inserted = await db.query(
        `INSERT INTO users (
           email, password_hash, full_name, role, status, organization_id, email_verified_at
         )
         VALUES ($1, $2, $3, 'superadmin', 'active', $4, NOW())
         RETURNING id, email`,
        [email, passwordHash, fullName, SYSTEM_ORGANIZATION_ID]
      );
      return inserted.rows[0];
    }
  );
};

run()
  .then((user) => console.log(`Provisioned superadmin account ${user.email}.`))
  .catch((error) => {
    console.error('Failed to provision superadmin account.', { code: error.code || 'UNKNOWN' });
    process.exitCode = 1;
  });
