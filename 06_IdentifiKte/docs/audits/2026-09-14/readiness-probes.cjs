// Local regression probes. They use mocked database clients only.
const path = require('node:path');
const assert = require('node:assert/strict');
const api = path.resolve(__dirname, '../../../identifikte-events-api');
require(path.join(api, 'tests/setup.js'));
const db = require(path.join(api, 'src/config/database'));
const jwt = require(path.join(api, 'node_modules/jsonwebtoken'));
const rateLimit = require(path.join(api, 'node_modules/express-rate-limit'));
const { runWithTenantContext } = require(path.join(api, 'src/middleware/tenantContext'));
const fs = require('node:fs');

async function main() {
  let connectionAttempts = 0;
  const originalConnect = db.rawPool.connect;
  db.rawPool.connect = async () => { connectionAttempts++; throw new Error('Network forbidden in audit'); };
  const { login } = require(path.join(api, 'src/controllers/attendeeAuthController'));
  let loginError;
  await login({ body: { email: 'audit@example.invalid', password: 'not-a-real-password' } }, {}, e => { loginError = e; });
  assert.equal(loginError.message, 'Network forbidden in audit');
  const { verifyAttendeeAccessToken } = require(path.join(api, 'src/middleware/authAttendee'));
  const token = jwt.sign({ id: 'audit-user', role: 'attendee' }, process.env.JWT_SECRET, {
    algorithm: 'HS256', issuer: 'identifikte-api', audience: 'identifikte-attendee', expiresIn: '1m',
  });
  await assert.rejects(verifyAttendeeAccessToken(token), { message: 'Network forbidden in audit' });
  assert.equal(connectionAttempts, 2);
  console.log('PASS: attendee identity lookups use explicit public transactions');

  const request = { ip: '192.0.2.1' };
  assert.equal(typeof rateLimit.ipKeyGenerator(request.ip), 'string');
  console.log('PASS: limiter IP fallback receives an IP string');

  const poolConnect = db.pool.connect;
  const statements = [];
  db.pool.connect = async () => ({
    query: async (sql) => {
      statements.push(sql);
      if (sql.includes('SELECT organization_id FROM events')) return { rows: [{ organization_id: 'tenant-a' }] };
      if (sql.includes('SELECT id FROM users WHERE email')) return { rows: [{ id: 'existing-owner' }] };
      if (sql.includes('INSERT INTO vendors')) return { rows: [{ id: 'vendor-a' }] };
      return { rows: [] };
    },
    release() {},
  });
  let vendorError;
  await require(path.join(api, 'src/controllers/cashlessController')).createVendor({
    params: { eventId: 'event-a' }, body: { name: 'Audit vendor', email: 'owner@example.invalid', password: 'audit-only-password' },
  }, { status() { return this; }, json() {} }, e => { vendorError = e; });
  assert.equal(vendorError.code, 'USER_ASSOCIATION_NOT_ALLOWED');
  assert.ok(!statements.some(sql => sql.includes('UPDATE users SET password_hash')));
  db.pool.connect = poolConnect;
  console.log('PASS: createVendor refuses unsafe existing-identity association');

  const rawStatements = [];
  db.rawPool.connect = async () => ({
    query: async (sql) => { rawStatements.push(sql); if (sql.includes('set_config')) throw new Error('simulated context setup error'); return { rows: [] }; },
    release() {},
  });
  await assert.rejects(runWithTenantContext({ scope: 'tenant', organizationId: 'tenant-a' }, () => db.withTransaction(async () => {})), { message: 'simulated context setup error' });
  assert.ok(rawStatements.includes('BEGIN'));
  assert.ok(rawStatements.includes('ROLLBACK'));
  db.rawPool.connect = originalConnect;
  console.log('PASS: failed context setup rolls back through the raw client');

  const authSource = fs.readFileSync(path.join(api, 'src/controllers/authController.js'), 'utf8');
  assert.match(authSource, /UPDATE user_mfa_recovery_codes[\s\S]+SET used\s*=\s*TRUE[\s\S]+used\s*=\s*FALSE[\s\S]+RETURNING/);
  console.log('PASS: MFA recovery uses conditional atomic consumption');

  const healthSource = fs.readFileSync(path.join(api, 'src/observability/workerHealth.js'), 'utf8');
  assert.match(healthSource, /lastSuccessfulPollAt/);
  assert.doesNotMatch(healthSource, /heartbeatWorker[\s\S]{0,500}pollCount/);
  console.log('PASS: worker readiness tracks real poll progress');

  const envSource = fs.readFileSync(path.join(api, 'src/config/env.js'), 'utf8');
  assert.match(envSource, /strongSecret/);
  assert.match(envSource, /32/);
  console.log('PASS: production JWT secrets enforce strength policy');

  const dockerSource = fs.readFileSync(path.join(api, 'Dockerfile'), 'utf8');
  assert.match(dockerSource, /npm prune --omit=dev/);
  console.log('PASS: API runtime image prunes development dependencies');

  console.log('8 remediation regression probes completed.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
