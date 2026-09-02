const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('../identifikte-events-api/node_modules/bcryptjs');
const db = require('../identifikte-events-api/src/config/database');

if (process.env.NODE_ENV === 'production' || process.env.APP_ENV === 'production') {
  throw new Error('Performance bootstrap refuses production');
}

const outputPath = process.env.PERFORMANCE_OUTPUT || process.env.GITHUB_OUTPUT;
const password = `Perf-${crypto.randomBytes(18).toString('base64url')}`;
const suffix = crypto.randomUUID().slice(0, 8);
const organizationId = crypto.randomUUID();
const adminId = crypto.randomUUID();
const staffId = crypto.randomUUID();
const eventId = crypto.randomUUID();
const adminEmail = `perf-admin-${suffix}@example.test`;
const staffEmail = `perf-staff-${suffix}@example.test`;
const eventSlug = `perf-event-${suffix}`;

const writeOutput = (key, value) => {
  if (!outputPath) return;
  fs.appendFileSync(outputPath, `${key}=${String(value).replace(/\n/g, '')}\n`);
};

const main = async () => {
  const passwordHash = await bcrypt.hash(password, 10);
  await db.withGlobalTransaction({ actor: { type: 'worker', name: 'performance-bootstrap' }, reason: 'isolated-performance-fixture' }, async (client) => {
    await client.query(`INSERT INTO organizations (id, name, active_plan_id) VALUES ($1, $2, (SELECT id FROM plans WHERE plan_code = 'pro' LIMIT 1))`, [organizationId, `Performance Test ${suffix}`]);
    await client.query(`INSERT INTO users (id, email, password_hash, full_name, role, status, organization_id, email_verified_at) VALUES ($1, $2, $3, 'Performance Admin', 'admin', 'active', $4, NOW()), ($5, $6, $3, 'Performance Staff', 'staff', 'active', $4, NOW())`, [adminId, adminEmail, passwordHash, organizationId, staffId, staffEmail]);
    await client.query(`INSERT INTO events (id, superadmin_id, admin_id, organization_id, name, description, slug, start_date, end_date, location, settings, status, registration_mode, registration_form_schema) VALUES ($1, $2, $2, $3, $4, 'Isolated performance fixture', $5, NOW() + INTERVAL '1 day', NOW() + INTERVAL '2 days', $6::jsonb, $7::jsonb, 'active', 'custom', $8::jsonb)`, [eventId, adminId, organizationId, `Performance Event ${suffix}`, eventSlug, JSON.stringify({ city: 'Buenos Aires' }), JSON.stringify({ capacity: 5000, price: 0 }), JSON.stringify({ fields: [{ id: 'full_name', key: 'full_name', type: 'text', required: true }, { id: 'email', key: 'email', type: 'email', required: true }] })]);
    await client.query(`INSERT INTO staff (event_id, user_id, organization_id, email, full_name, role, permissions, status) VALUES ($1, $2, $3, $4, 'Performance Staff', 'checker', $5::jsonb, 'active')`, [eventId, staffId, organizationId, staffEmail, JSON.stringify({ 'registrations.read': true, 'scanner.access': true })]);
  });
  writeOutput('admin_email', adminEmail);
  writeOutput('password', password);
  writeOutput('event_slug', eventSlug);
  writeOutput('organization_id', organizationId);
  writeOutput('event_id', eventId);
};

main().catch((error) => { console.error('Performance bootstrap failed:', error.message); process.exitCode = 1; }).finally(() => db.pool.end());
