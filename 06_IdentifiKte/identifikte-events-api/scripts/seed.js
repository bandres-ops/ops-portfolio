require('dotenv').config();

const db = require('../src/config/database');
const { hashPassword } = require('../src/controllers/authController');
const { logger } = require('../src/config/logger');
const { runWithGlobalContext } = require('../src/middleware/tenantContext');

const SUPERADMIN_EMAIL = process.env.SUPERADMIN_EMAIL?.trim().toLowerCase();
const SUPERADMIN_PASSWORD = process.env.SUPERADMIN_PASSWORD;
const SUPERADMIN_FULL_NAME = 'Super Admin';

const fail = (message) => {
  logger.error({ message }, 'Seed error');
  process.exitCode = 1;
};

const main = async () => {
  if (!SUPERADMIN_EMAIL) {
    throw new Error('SUPERADMIN_EMAIL is required');
  }

  if (!SUPERADMIN_PASSWORD) {
    throw new Error('SUPERADMIN_PASSWORD is required');
  }

  const passwordHash = await hashPassword(SUPERADMIN_PASSWORD);

  const result = await runWithGlobalContext(
    { actor: { type: 'system_auth' }, reason: 'seed-superadmin' },
    () => db.query(
    `
      INSERT INTO users (email, password_hash, full_name, role, status, organization_id, email_verified_at)
      VALUES ($1, $2, $3, 'superadmin', 'active', '00000000-0000-0000-0000-000000000001', NOW())
      ON CONFLICT (email) DO UPDATE SET
        password_hash = EXCLUDED.password_hash,
        full_name = EXCLUDED.full_name,
        role = EXCLUDED.role,
        status = EXCLUDED.status,
        email_verified_at = COALESCE(users.email_verified_at, NOW()),
        updated_at = NOW()
      RETURNING id, email, full_name, role, status
    `,
    [SUPERADMIN_EMAIL, passwordHash, SUPERADMIN_FULL_NAME]
    )
  );

  const user = result.rows[0];
  logger.info({ userId: user.id, email: user.email }, 'Superadmin ready');
};

main()
  .catch((err) => {
    fail(err.message || 'Unexpected error while seeding');
  })
  .finally(async () => {
    await db.pool.end();
  });
