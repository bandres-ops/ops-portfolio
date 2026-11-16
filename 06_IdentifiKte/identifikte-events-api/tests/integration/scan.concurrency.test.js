import request from 'supertest';
import app from '../../src/app.js';
import db from './testDatabase.js';
import crypto from 'crypto';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import helpers from './helpers.js';
import { createRequire } from 'node:module';

const { prepareDatabase, resetDatabase } = helpers;
const require = createRequire(import.meta.url);
const { logger } = require('../../src/config/logger.js');

describe('Scanner Concurrency and Double-Scan Prevention (Financial Grade)', () => {
  let eventId;
  let adminId = 'a1b2c3d4-e5f6-7890-1234-56789abcdef0';
  let staffId = 'b2c3d4e5-f678-9012-3456-789abcdef012';
  let staffToken;
  let eventSlug;
  let organizationId;
  const qrSecret = 'scan-concurrency-test-secret';
  const password = 'ScanTestPassword123!';
  const bcrypt = require('bcryptjs');

  beforeAll(async () => {
    prepareDatabase();
    await resetDatabase();
    const organization = await db.pool.query(
      `INSERT INTO organizations (name, active_plan_id)
       SELECT 'Scanner Concurrency Test', id FROM plans WHERE plan_code = 'standard'
       RETURNING id`
    );
    organizationId = organization.rows[0].id;
    const passwordHash = await bcrypt.hash(password, 4);
    // Insert mock admin & staff users
    await db.pool.query(
      `INSERT INTO users (id, full_name, email, password_hash, role, status, organization_id, email_verified_at)
       VALUES ($1, 'Admin Test', 'admin_scan@test.com', $2, 'admin', 'active', $3, NOW())
       ON CONFLICT DO NOTHING`,
      [adminId, passwordHash, organizationId]
    );

    await db.pool.query(
      `INSERT INTO users (id, full_name, email, password_hash, role, status, organization_id, email_verified_at)
       VALUES ($1, 'Staff Test', 'staff_scan@test.com', $2, 'staff', 'active', $3, NOW())
       ON CONFLICT DO NOTHING`,
      [staffId, passwordHash, organizationId]
    );

    const slugSuffix = crypto.randomUUID().slice(0, 8);
    eventSlug = `scan-event-${slugSuffix}`;

    const result = await db.pool.query(
      `
        INSERT INTO events (
          admin_id,
          superadmin_id,
          name,
          slug,
          status,
          start_date,
          end_date,
          settings,
          registration_form_schema,
          organization_id
        )
        VALUES ($1, $1, $2, $3, 'active', NOW(), NOW() + INTERVAL '1 day', $4::jsonb, $5::jsonb, $6)
        RETURNING id
      `,
      [
        adminId,
        'Scan Concurrency Event',
        eventSlug,
        JSON.stringify({ capacity: 100, qr_secret: qrSecret }),
        JSON.stringify({
          fields: [
            { id: 'full_name', key: 'full_name', type: 'text', required: true },
            { id: 'email', key: 'email', type: 'email', required: true }
          ]
        }),
        organizationId
      ]
    );

    eventId = result.rows[0].id;

    await db.pool.query(
      `INSERT INTO staff (event_id, user_id, full_name, email, role, status, organization_id) VALUES ($1, $2, 'Staff Test', 'staff_scan@test.com', 'checker', 'active', $3)`,
      [eventId, staffId, organizationId]
    );

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'staff_scan@test.com', password })
      .expect(200);
    staffToken = login.body.data.accessToken;
    expect(staffToken).toBeTruthy();
  });

  afterAll(async () => {
    await resetDatabase();
    await db.pool.query('DELETE FROM organizations WHERE id = $1', [organizationId]);
  });

  it('should prevent double check-in when multiple scanners scan the exact same QR concurrently', async () => {
    // 1. Create a paid registration directly in the database
    const regResult = await db.pool.query(
      `
        INSERT INTO registrations (
          event_id, full_name, email, qr_code, payment_status, ticket_type, organization_id
        )
        VALUES ($1, 'John Doe', 'john.scan@test.com', NULL, 'paid', 'General', $2)
        RETURNING id
      `,
      [eventId, organizationId]
    );
    const regId = regResult.rows[0].id;
    const identity = await db.pool.query('INSERT INTO participant_identities(created_in_organization_id) VALUES($1) RETURNING id', [organizationId]);
    const profile = await db.pool.query('INSERT INTO organization_participant_profiles(organization_id,participant_identity_id,full_name) VALUES($1,$2,$3) RETURNING id', [organizationId, identity.rows[0].id, 'John Doe']);
    await db.pool.query('UPDATE registrations_base SET participant_profile_id=$1 WHERE id=$2', [profile.rows[0].id, regId]);
    const token = crypto.randomBytes(32).toString('hex');
    const qrCode = 'idk:p1:' + token;
    await db.pool.query("INSERT INTO participant_credentials(organization_id,participant_profile_id,token_hash,issued_by) VALUES($1,$2,$3,$4)", [organizationId, profile.rows[0].id, crypto.createHash('sha256').update(token).digest('hex'), adminId]);

    // 2. Simulate 10 simultaneous scan requests for the SAME QR CODE
    const auditWriteError = vi.spyOn(logger, 'error').mockImplementation(() => logger);
    try {
      const requests = Array.from({ length: 10 }).map(() => {
        return request(app)
          .post(`/api/events/${eventId}/scanner/scan`)
          .set('Authorization', `Bearer ${staffToken}`)
          .send({ code: qrCode });
      });

      const responses = await Promise.all(requests);

      // 3. Analyze the results
      const successful = responses.filter(r => r.body?.data?.status === 'valid');
      const alreadyUsed = responses.filter(r => r.body?.data?.status === 'already_used');

      // Exactly ONE should succeed
      expect(successful.length).toBe(1);
      // The rest (9) should receive already_used
      expect(alreadyUsed.length).toBe(9);

      // 4. Verify in DB there is exactly ONE scan record
      const scansRes = await db.pool.query('SELECT * FROM scans WHERE registration_id = $1', [regId]);
      expect(scansRes.rows.length).toBe(1);

      // 5. Verify the registration is checked in
      const finalReg = await db.pool.query('SELECT checked_in, checked_in_at FROM registrations WHERE id = $1', [regId]);
      expect(finalReg.rows[0].checked_in).toBe(true);
      expect(finalReg.rows[0].checked_in_at).toBeDefined();

      let auditRows;
      await vi.waitFor(async () => {
        const result = await db.pool.query(
          `SELECT action, entity, entity_id, event_id, user_id, role,
                  organization_id, details
           FROM audit_logs WHERE action = 'checkin_qr' AND event_id = $1`,
          [eventId]
        );
        auditRows = result.rows;
        if (auditRows.length !== 10) throw new Error('QR audit writes have not all settled');
      }, { timeout: 1500, interval: 20 });

      const persistedCheckin = auditRows.find((row) => row.entity_id === regId);
      expect(persistedCheckin).toMatchObject({
        action: 'checkin_qr',
        entity: 'registration',
        entity_id: regId,
        event_id: eventId,
        user_id: staffId,
        role: 'staff',
        organization_id: organizationId,
      });
      expect(JSON.stringify(persistedCheckin.details)).not.toContain(qrCode);
      expect(auditWriteError.mock.calls.flat().some((entry) =>
        entry?.action === 'checkin_qr' && entry?.errorCode === 'AUDIT_WRITE_FAILED'
      )).toBe(false);
    } finally {
      auditWriteError.mockRestore();
    }
  });
});

