const fs = require('fs/promises');
const path = require('path');
const { execFileSync } = require('child_process');
const bcrypt = require('bcryptjs');
const db = require('./testDatabase');

const projectRoot = path.resolve(__dirname, '../..');
const uploadsDir = path.join(projectRoot, 'uploads', 'qr-codes');

const truncateSql = `
  TRUNCATE TABLE
    emergency_controls,
    export_jobs,
    financial_ledger_entries,
    provider_webhook_receipts,
    stored_files,
    email_jobs,
    audit_logs,
    scans,
    staff_locations,
    password_reset_tokens,
    auth_refresh_sessions,
    staff,
    registrations_base,
    events_base,
    users
  RESTART IDENTITY CASCADE;
`;

const prepareDatabase = () => {
  execFileSync(process.execPath, [path.join(projectRoot, 'scripts', 'migrate.js'), 'up'], {
    cwd: projectRoot,
    env: process.env,
    stdio: 'inherit',
  });
};

const resetDatabase = async () => {
  await db.query(truncateSql);
  await fs.rm(uploadsDir, { recursive: true, force: true });
};

const createUser = async ({ email, password, fullName, role, status = 'active' }) => {
  const passwordHash = await bcrypt.hash(password, 4);
  const result = await db.query(
    `
      INSERT INTO users (email, password_hash, full_name, role, status)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, email, full_name, role, status
    `,
    [email.toLowerCase(), passwordHash, fullName, role, status]
  );

  return result.rows[0];
};

const createEvent = async ({
  superadminId,
  adminId,
  name,
  slug,
  price,
  capacity = 100,
  status = 'active',
}) => {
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
        status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10)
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
    ]
  );

  return result.rows[0];
};

const createStaff = async ({ eventId, userId, email, fullName, role = 'checker' }) => {
  const result = await db.query(
    `
      INSERT INTO staff (event_id, user_id, email, full_name, role, permissions, status)
      VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'active')
      RETURNING *
    `,
    [eventId, userId, email.toLowerCase(), fullName, role, JSON.stringify({})]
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
}) => {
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
        additional_data
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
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
    ]
  );

  return result.rows[0];
};

const seedBaseFixtures = async () => {
  const password = 'Password123!';
  const superadmin = await createUser({
    email: 'superadmin@example.test',
    password,
    fullName: 'Super Admin',
    role: 'superadmin',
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

const getQrImagePath = (qrCode) => path.join(uploadsDir, `${qrCode}.png`);

module.exports = {
  prepareDatabase,
  resetDatabase,
  seedBaseFixtures,
  createUser,
  createEvent,
  authHeaders,
  getQrImagePath,
  uploadsDir,
};
