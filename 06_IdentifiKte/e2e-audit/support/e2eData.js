const crypto = require('node:crypto');
const path = require('node:path');
const bcrypt = require(path.resolve(__dirname, '../../identifikte-events-api/node_modules/bcryptjs'));

const apiRoot = path.resolve(__dirname, '../../identifikte-events-api');
let db;
let prepareDatabase;
let resetDatabase;

const password = 'E2E-Test-Password-123!';

const configureTestEnvironment = () => {
  process.env.NODE_ENV = 'test';
  process.env.PORT = process.env.PORT || '3000';
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgresql://testuser:testpassword@127.0.0.1:5433/identifikte_test';
  if (!/identifikte_test/i.test(new URL(process.env.DATABASE_URL).pathname)) {
    throw new Error('E2E fixtures require a database named identifikte_test');
  }
  process.env.JWT_SECRET = process.env.TEST_JWT_SECRET || 'e2e-jwt-secret';
  process.env.JWT_REFRESH_SECRET = process.env.TEST_JWT_REFRESH_SECRET || 'e2e-refresh-secret';
  process.env.FRONTEND_URL = process.env.TEST_FRONTEND_URL || 'http://127.0.0.1:5175';
  process.env.PUBLIC_API_URL = process.env.E2E_API_URL || 'http://127.0.0.1:3000';
  process.env.MERCADOPAGO_ACCESS_TOKEN = 'e2e-mock-token';
  process.env.MERCADOPAGO_WEBHOOK_SECRET = 'e2e-webhook-secret-1234';
  process.env.MERCADOPAGO_WEBHOOK_URL = `${process.env.PUBLIC_API_URL}/api/public/payments/mercadopago/webhook`;
  process.env.AUTH_COOKIE_SECURE = 'false';
  process.env.AUTH_COOKIE_SAMESITE = 'lax';
  process.env.USE_REDIS = process.env.USE_REDIS || 'false';
  process.env.LOG_LEVEL = 'silent';
};

const loadApiTestInfrastructure = () => {
  if (db) return;
  db = require(path.join(apiRoot, 'tests/integration/testDatabase'));
  ({ prepareDatabase, resetDatabase } = require(path.join(apiRoot, 'tests/integration/helpers')));
};

const createOrganization = async (id, name) => {
  await db.query(
    `INSERT INTO organizations (id, name, active_plan_id)
     VALUES ($1, $2, (SELECT id FROM plans WHERE plan_code = 'pro' OR name = 'Pro' LIMIT 1))
     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`,
    [id, name]
  );
};

const createUser = async ({ id, email, fullName, role, organizationId }) => {
  const passwordHash = await bcrypt.hash(password, 4);
  await db.query(
    `INSERT INTO users (id, email, password_hash, full_name, role, status, organization_id, email_verified_at)
     VALUES ($1, $2, $3, $4, $5, 'active', $6, NOW())`,
    [id, email, passwordHash, fullName, role, organizationId]
  );
};

const createEvent = async ({ id, organizationId, adminId, name, slug }) => {
  const startDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const endDate = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
  await db.withTenantTransaction(organizationId, (client) => client.query(
    `INSERT INTO events (
      id, superadmin_id, admin_id, organization_id, name, description, slug,
      start_date, end_date, location, settings, status, registration_mode,
      registration_form_schema
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, 'active', 'custom', $12::jsonb)`,
    [
      id,
      adminId,
      adminId,
      organizationId,
      name,
      `${name} description`,
      slug,
      startDate,
      endDate,
      JSON.stringify({ city: 'Buenos Aires' }),
      JSON.stringify({ capacity: 50, price: 0 }),
      JSON.stringify({ fields: [
        { id: 'full_name', key: 'full_name', type: 'text', required: true },
        { id: 'email', key: 'email', type: 'email', required: true },
        { id: 'phone', key: 'phone', type: 'text', required: true },
      ] }),
    ]
  ));
};

const bootstrap = async () => {
  configureTestEnvironment();
  loadApiTestInfrastructure();
  prepareDatabase();
  await resetDatabase();

  const organizationA = crypto.randomUUID();
  const organizationB = crypto.randomUUID();
  const organizationStandard = crypto.randomUUID();
  const adminA = crypto.randomUUID();
  const adminB = crypto.randomUUID();
  const adminStandard = crypto.randomUUID();
  const staffA = crypto.randomUUID();
  const eventB = crypto.randomUUID();
  const suffix = crypto.randomUUID().slice(0, 8);

  await createOrganization(organizationA, `E2E Organization A ${suffix}`);
  await createOrganization(organizationB, `E2E Organization B ${suffix}`);
  await db.query(
    `INSERT INTO organizations (id, name, active_plan_id)
     VALUES ($1, $2, (SELECT id FROM plans WHERE plan_code = 'standard' LIMIT 1))`,
    [organizationStandard, `E2E Standard Organization ${suffix}`]
  );
  await createUser({ id: adminA, email: `e2e-admin-${suffix}@example.test`, fullName: 'E2E Organizer', role: 'admin', organizationId: organizationA });
  await createUser({ id: adminB, email: `e2e-admin-b-${suffix}@example.test`, fullName: 'E2E Organizer B', role: 'admin', organizationId: organizationB });
  await createUser({ id: adminStandard, email: `e2e-admin-standard-${suffix}@example.test`, fullName: 'E2E Standard Organizer', role: 'admin', organizationId: organizationStandard });
  await createUser({ id: staffA, email: `e2e-staff-${suffix}@example.test`, fullName: 'E2E Scanner', role: 'staff', organizationId: organizationA });
  await createEvent({ id: eventB, organizationId: organizationB, adminId: adminB, name: `Org B Private Event ${suffix}`, slug: `org-b-private-${suffix}` });

  return {
    apiBaseURL: process.env.PUBLIC_API_URL,
    adminBaseURL: process.env.E2E_ADMIN_URL || 'http://127.0.0.1:5175',
    password,
    organizationA,
    organizationB,
    organizationStandard,
    admin: { email: `e2e-admin-${suffix}@example.test`, id: adminA },
    standardAdmin: { email: `e2e-admin-standard-${suffix}@example.test`, id: adminStandard },
    staff: { email: `e2e-staff-${suffix}@example.test`, id: staffA },
    eventB,
    publicSlug: `e2e-critical-${suffix}`,
    eventName: `E2E Critical Event ${suffix}`,
  };
};

const addStaffToEvent = async ({ eventId, userId, organizationId }) => {
  await db.query(
    `INSERT INTO staff (event_id, user_id, organization_id, email, full_name, role, permissions, status)
     SELECT $1, id, $3, email, full_name, 'checker', $4::jsonb, 'active'
     FROM users WHERE id = $2`,
    [eventId, userId, organizationId, JSON.stringify({ 'registrations.read': true, 'scanner.access': true })]
  );
};

const cleanup = async (fixture) => {
  if (!fixture) return;
  await db.query('DELETE FROM organizations WHERE id IN ($1, $2, $3)', [fixture.organizationA, fixture.organizationB, fixture.organizationStandard]);
  await db.pool.end();
};

module.exports = { bootstrap, addStaffToEvent, cleanup };
