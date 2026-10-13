import fs from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import testDb from './testDatabase.js';

const require = createRequire(import.meta.url);
const { runWithTenantContext } = require('../../src/middleware/tenantContext.js');
const fixturePath = '/tmp/identifikte-phase3-historical-fixture.json';
const target = new URL(process.env.TEST_DATABASE_URL || '');

describe('Historical registration QR migration compatibility', () => {
  let fixture;
  let scanRegistration;
  let staffId;

  beforeAll(async () => {
    if (process.env.NODE_ENV !== 'test'
      || target.hostname !== '127.0.0.1'
      || target.port !== '5434'
      || target.pathname !== '/identifikte_ephemeral_phase3_history_fixture_test') {
      throw new Error('Refusing historical QR scan test outside its dedicated local database');
    }
    fixture = JSON.parse(await fs.readFile(fixturePath, 'utf8'));
    ({ scanRegistration } = require('../../src/controllers/adminController.js'));
    const migrationResult = await testDb.pool.query(
      "SELECT count(*)::int AS count FROM schema_migrations WHERE version IN ('0116_participant_identity_organization_profiles', '0117_participant_credentials')",
    );
    expect(migrationResult.rows[0].count).toBe(2);
    const admin = await testDb.pool.query("SELECT id FROM users WHERE email = 'history-admin@phase3.test'");
    expect(admin.rows).toHaveLength(1);
    const existingStaff = await testDb.pool.query(
      'SELECT id FROM staff WHERE event_id = $1 AND user_id = $2',
      [fixture.event, admin.rows[0].id],
    );
    if (existingStaff.rows[0]) {
      staffId = existingStaff.rows[0].id;
    } else {
      const staff = await testDb.pool.query(
        `INSERT INTO staff (event_id, user_id, email, full_name, role, permissions, status, organization_id)
         VALUES ($1, $2, 'history-checker@phase3.test', 'Historical QR Checker', 'checker', '{}'::jsonb, 'active', $3)
         RETURNING id`,
        [fixture.event, admin.rows[0].id, fixture.org],
      );
      staffId = staff.rows[0].id;
    }
  });

  it.each([[1, 0], [2, 1]])('preserves and scans a pre-0116 v%s ticket QR after migrations', async (_version, index) => {
    const old = fixture.before[index];
    const code = fixture.fixtures.find((item) => item.id === old.id).qr;
    const res = {
      statusCode: 200,
      status(value) { this.statusCode = value; return this; },
      json(value) { this.body = value; return this; },
    };
    let nextError;
    await runWithTenantContext({ organizationId: fixture.org, scope: 'tenant' }, () => scanRegistration({
      params: { eventId: fixture.event },
      body: { code },
      eventAccess: { staffId },
      user: { id: staffId, role: 'staff', organizationId: fixture.org },
    }, res, (error) => { nextError = error; }));

    expect(nextError).toBeUndefined();
    expect(res.statusCode).toBe(200);
    // This dedicated fixture may have been scanned by an earlier run. Both
    // statuses prove the legacy QR resolved to the unchanged historical row.
    expect(['valid', 'already_used']).toContain(res.body.data.status);
    const after = await testDb.pool.query(
      'SELECT participant_profile_id, qr_code, checked_in FROM registrations_base WHERE id = $1', [old.id],
    );
    expect(after.rows).toHaveLength(1);
    expect(after.rows[0]).toMatchObject({ participant_profile_id: null, qr_code: code, checked_in: true });
  });
});
