const path = require('path');
const { execFileSync } = require('child_process');
const bcrypt = require('bcryptjs');
const db = require('./testDatabase');
const { clearTestQrDirectory } = require('../testStorage');
const { getQrKey } = require('../../src/services/registrationQrCode');
const { validateTestDatabaseTarget, runWithDisposableTestDatabase } = require('../../scripts/testDatabaseSafety');

const projectRoot = path.resolve(__dirname, '../..');
const testStorageDir = process.env.STORAGE_LOCAL_DIR;
const uploadsDir = path.join(testStorageDir, 'qr-codes');
const SYSTEM_ORGANIZATION_ID = '00000000-0000-0000-0000-000000000001';
let fixtureOrganizationId = null;

const assertTestDatabaseTarget = () => {
  return validateTestDatabaseTarget(process.env);
};

const truncateSql = `
  TRUNCATE TABLE
    card_print_job_history,
    card_print_job_vault,
    card_print_job_items,
    card_print_jobs,
    card_template_versions,
    card_templates,
    participant_card_history,
    participant_cards,
    organization_card_counters,
    participant_credentials,
    organization_participant_profiles,
    participant_identities,
    emergency_controls,
    export_jobs,
    financial_ledger_entries,
    provider_webhook_receipts,
    stored_files,
    email_jobs,
    audit_logs,
    attendance_control_history,
    attendance_control_incident_history,
    attendance_control_incidents,
    attendance_control_presence,
    attendance_control_roster,
    attendance_controls,
    scans,
    staff_locations,
    password_reset_tokens,
    auth_refresh_sessions,
    attendee_refresh_sessions,
    staff,
    registrations_base,
    events_base,
    attendees,
    users
  RESTART IDENTITY CASCADE;
`;

const prepareDatabase = () => {
  return runWithDisposableTestDatabase(() => {
    execFileSync(process.execPath, [path.join(projectRoot, 'scripts', 'migrate.js'), 'up'], {
      cwd: projectRoot,
      env: process.env,
      stdio: 'inherit',
    });
  });
};

const resetDatabase = async () => {
  return runWithDisposableTestDatabase(async () => {
    await db.query(truncateSql);
    if (fixtureOrganizationId) {
      await db.query('DELETE FROM organizations WHERE id = $1', [fixtureOrganizationId]);
      fixtureOrganizationId = null;
    }
    await clearTestQrDirectory(testStorageDir);
  });
};

const createUser = async ({
  email,
  password,
  fullName,
  role,
  status = 'active',
  organizationId = fixtureOrganizationId,
  emailVerifiedAt = new Date(),
}) => {
  if (!organizationId) throw new Error('Integration user fixture requires an existing organization');
  const passwordHash = await bcrypt.hash(password, 4);
  const result = await db.query(
    `
      INSERT INTO users (email, password_hash, full_name, role, status, organization_id, email_verified_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id, email, full_name, role, status, organization_id, email_verified_at
    `,
    [email.toLowerCase(), passwordHash, fullName, role, status, organizationId, emailVerifiedAt]
  );

  return result.rows[0];
};

const createEvent = async ({
  superadminId,
  adminId,
  organizationId = fixtureOrganizationId,
  name,
  slug,
  price,
  capacity = 100,
  status = 'active',
}) => {
  if (!organizationId) throw new Error('Integration event fixture requires an existing organization');
  const startDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const endDate = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
  const result = await db.query(
    `
      INSERT INTO events (
        superadmin_id,
        admin_id,
        name,
        description,
        slug,
        start_date,
        end_date,
        location,
        settings,
        status,
        organization_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10, $11)
      RETURNING *
    `,
    [
      superadminId,
      adminId,
      name,
      `${name} description`,
      slug,
      startDate,
      endDate,
      JSON.stringify({
        name: `${name} Venue`,
        address: '123 Main St',
        city: 'Buenos Aires',
        state: 'AR',
      }),
      JSON.stringify({
        capacity,
        price,
      }),
      status,
      organizationId,
    ]
  );

  return result.rows[0];
};

const createStaff = async ({ eventId, userId, email, fullName, role = 'checker', organizationId = fixtureOrganizationId }) => {
  if (!organizationId) throw new Error('Integration staff fixture requires an existing organization');
  const result = await db.query(
    `
      INSERT INTO staff (event_id, user_id, email, full_name, role, permissions, status, organization_id)
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'active', $7)
      RETURNING *
    `,
    [eventId, userId, email.toLowerCase(), fullName, role, JSON.stringify({}), organizationId]
  );

  return result.rows[0];
};

const createRegistration = async ({
  eventId,
  fullName,
  email,
  phone = '+54 11 5555 5555',
  ticketType = 'General',
  ticketPrice = 1500,
  paymentStatus = 'pending',
  organizationId = fixtureOrganizationId,
}) => {
  if (!organizationId) throw new Error('Integration registration fixture requires an existing organization');
  const result = await db.query(
    `
      INSERT INTO registrations (
        event_id,
        full_name,
        email,
        phone,
        ticket_type,
        ticket_price,
        payment_status,
        additional_data,
        organization_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
      RETURNING *
    `,
    [
      eventId,
      fullName,
      email.toLowerCase(),
      phone,
      ticketType,
      ticketPrice,
      paymentStatus,
      JSON.stringify({}),
      organizationId,
    ]
  );

  return result.rows[0];
};

const seedBaseFixtures = async () => {
  const password = 'Password123!';
  const systemOrganization = await db.query('SELECT id FROM organizations WHERE id = $1', [SYSTEM_ORGANIZATION_ID]);
  if (!systemOrganization.rows[0]) throw new Error('Required system organization is missing from the migrated test database');
  const testOrganization = await db.query(
    `INSERT INTO organizations (name, active_plan_id)
     SELECT 'IdentifiKte Integration Test Organization', id
     FROM plans WHERE plan_code = 'standard'
     RETURNING id`
  );
  if (!testOrganization.rows[0]) throw new Error('Required Standard plan is missing from the migrated test database');
  fixtureOrganizationId = testOrganization.rows[0].id;
  const superadmin = await createUser({
    email: 'superadmin@example.test',
    password,
    fullName: 'Super Admin',
    role: 'superadmin',
    organizationId: systemOrganization.rows[0].id,
  });
  const admin = await createUser({
    email: 'admin@example.test',
    password,
    fullName: 'Admin User',
    role: 'admin',
  });
  const staffUser = await createUser({
    email: 'staff@example.test',
    password,
    fullName: 'Staff User',
    role: 'staff',
  });

  const freeEvent = await createEvent({
    superadminId: superadmin.id,
    adminId: admin.id,
    name: 'Free Event',
    slug: 'free-event',
    price: 0,
    capacity: 100,
  });

  const paidEvent = await createEvent({
    superadminId: superadmin.id,
    adminId: admin.id,
    name: 'Paid Event',
    slug: 'paid-event',
    price: 1500,
    capacity: 100,
  });

  await createStaff({
    eventId: paidEvent.id,
    userId: staffUser.id,
    email: staffUser.email,
    fullName: staffUser.full_name,
    role: 'checker',
  });

  const pendingRegistration = await createRegistration({
    eventId: paidEvent.id,
    fullName: 'Pending Guest',
    email: 'pending@example.test',
    phone: '+54 11 4444 4444',
    ticketType: 'General',
    ticketPrice: 1500,
    paymentStatus: 'pending',
  });

  return {
    password,
    superadmin,
    admin,
    staffUser,
    freeEvent,
    paidEvent,
    pendingRegistration,
  };
};

const authHeaders = (token) => ({
  Authorization: `Bearer ${token}`,
});

const getQrImagePath = (qrCode) => path.join(testStorageDir, getQrKey(qrCode));

module.exports = {
  grantCurrentSubscription: async (organizationId, planCode = 'pro') => {
    return db.query(`INSERT INTO subscriptions(organization_id,plan_id,status,current_period_start,current_period_end)
      SELECT $1,id,'active',NOW()-INTERVAL '1 day',NOW()+INTERVAL '1 month' FROM plans WHERE plan_code=$2`,
    [organizationId, planCode]);
  },
  prepareDatabase,
  assertTestDatabaseTarget,
  resetDatabase,
  seedBaseFixtures,
  createUser,
  createEvent,
  createRegistration,
  authHeaders,
  getQrImagePath,
  uploadsDir,
};
