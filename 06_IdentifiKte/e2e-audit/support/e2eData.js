const crypto = require('node:crypto');
const path = require('node:path');
const bcrypt = require(path.resolve(__dirname, '../../identifikte-events-api/node_modules/bcryptjs'));
const { configureTestEnvironment } = require('./testEnvironment');

const apiRoot = path.resolve(__dirname, '../../identifikte-events-api');
let db;
let prepareDatabase;
let resetDatabase;

const password = 'E2E-Test-Password-123!';

const loadApiTestInfrastructure = () => {
  if (db) return;
  db = require(path.join(apiRoot, 'tests/integration/testDatabase'));
  ({ prepareDatabase, resetDatabase } = require(path.join(apiRoot, 'tests/integration/helpers')));
};

const createOrganization = async (id, name, mercadoPagoUserId) => {
  await db.query(
    `INSERT INTO organizations (id, name, active_plan_id)
     VALUES ($1, $2, (SELECT id FROM plans WHERE plan_code = 'pro' OR name = 'Pro' LIMIT 1))
     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`,
    [id, name]
  );
  await db.withTenantTransaction(id, (client) => client.query(
    `INSERT INTO billing_details (organization_id, mp_access_token, mp_user_id, mp_expires_at)
     VALUES ($1, 'e2e-mock-token-only', $2, NOW() + INTERVAL '180 days')
     ON CONFLICT (organization_id) DO UPDATE SET
       mp_access_token = EXCLUDED.mp_access_token,
       mp_user_id = EXCLUDED.mp_user_id,
       mp_expires_at = EXCLUDED.mp_expires_at`,
    [id, mercadoPagoUserId]
  ));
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
  await prepareDatabase();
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

  await createOrganization(organizationA, `E2E Organization A ${suffix}`, 'e2e-seller');
  await createOrganization(organizationB, `E2E Organization B ${suffix}`, 'e2e-seller-b');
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
  configureTestEnvironment();
  await resetDatabase();
  // resetDatabase preserves organizations; remove only this local fixture's
  // organizations so their fake Mercado Pago seller cannot shadow the next suite.
  await db.query('DELETE FROM organizations WHERE id = ANY($1::uuid[])', [
    [fixture.organizationA, fixture.organizationB, fixture.organizationStandard],
  ]);
  await db.pool.end();
};

const addCommissionFixture = async (fixture) => {
  const id = crypto.randomUUID();
  const email = `e2e-commission-${id.slice(0, 8)}@example.test`;
  await createUser({ id, email, fullName: 'E2E Commission Superadmin', role: 'superadmin', organizationId: fixture.organizationA });
  const eventId = crypto.randomUUID();
  await createEvent({ id: eventId, organizationId: fixture.organizationA, adminId: fixture.admin.id,
    name: 'E2E Commission Event', slug: `commission-${eventId}` });
  await db.query(`INSERT INTO registrations_base(event_id,organization_id,full_name,email,phone,ticket_type,
    ticket_price,payment_status,currency,base_amount,buyer_total,identifikte_fee_percent,identifikte_fee_amount,additional_data)
    VALUES($1,$2,'E2E Commission Participant',$3,'555','General',1000,'paid','ARS',1000,1000,10,100,
      '{"organization_commission_snapshot":{}}'::jsonb)`, [eventId, fixture.organizationA, `participant-${id}@example.test`]);
  const organization = await db.query('SELECT name FROM organizations WHERE id=$1', [fixture.organizationA]);
  return { ...fixture, superadmin: { id, email }, commissionOrganizationName: organization.rows[0].name };
};
const addCardAuditFixture=async(fixture)=>{
 const profileId=await db.withTenantTransaction(fixture.organizationA,async client=>{
  const identity=(await client.query('INSERT INTO participant_identities(created_in_organization_id) VALUES($1) RETURNING id',[fixture.organizationA])).rows[0];
  return (await client.query(`INSERT INTO organization_participant_profiles(organization_id,participant_identity_id,full_name,card_data)
    VALUES($1,$2,'E2E Audit Person','{"document_number":"E2E_OLD_DOC"}'::jsonb) RETURNING id`,[fixture.organizationA,identity.id])).rows[0].id;
 });
 return profileId;
};
module.exports = { bootstrap, addStaffToEvent, cleanup, addCommissionFixture,addCardAuditFixture };


