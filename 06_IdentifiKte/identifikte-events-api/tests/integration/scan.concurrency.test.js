import request from 'supertest';
import app from '../../src/app.js';
import db from './testDatabase.js';
import crypto from 'crypto';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import helpers from './helpers.js';
import { createRequire } from 'node:module';

const { prepareDatabase } = helpers;
const require = createRequire(import.meta.url);
const { generateQrPayload } = require('../../src/services/qrCrypto.js');

describe('Scanner Concurrency and Double-Scan Prevention (Financial Grade)', () => {
  let eventId;
  let adminId = 'a1b2c3d4-e5f6-7890-1234-56789abcdef0';
  let staffId = 'b2c3d4e5-f678-9012-3456-789abcdef012';
  let staffToken;
  let eventSlug;
  const qrSecret = 'scan-concurrency-test-secret';

  beforeAll(async () => {
    prepareDatabase();
    // Insert mock admin & staff users
    await db.pool.query(
      `INSERT INTO users (id, full_name, email, password_hash, role, status)
       VALUES ($1, 'Admin Test', 'admin_scan@test.com', 'hash', 'admin', 'active')
       ON CONFLICT DO NOTHING`,
      [adminId]
    );

    await db.pool.query(
      `INSERT INTO users (id, full_name, email, password_hash, role, status)
       VALUES ($1, 'Staff Test', 'staff_scan@test.com', 'hash', 'staff', 'active')
       ON CONFLICT DO NOTHING`,
      [staffId]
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
          registration_form_schema
        )
        VALUES ($1, $1, $2, $3, 'active', NOW(), NOW() + INTERVAL '1 day', $4::jsonb, $5::jsonb)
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
        })
      ]
    );

    eventId = result.rows[0].id;

    await db.pool.query(
      `INSERT INTO staff (event_id, user_id, full_name, email, role, status) VALUES ($1, $2, 'Staff Test', 'staff_scan@test.com', 'checker', 'active')`,
      [eventId, staffId]
    );

    const jwt = require('jsonwebtoken');
    staffToken = jwt.sign(
      { id: staffId, role: 'staff' },
      process.env.JWT_SECRET || 'test_secret',
      { expiresIn: '1h' }
    );
  });

  afterAll(async () => {
    await db.pool.query('DELETE FROM scans WHERE registration_id IN (SELECT id FROM registrations WHERE event_id = $1)', [eventId]);
    await db.pool.query('DELETE FROM registrations WHERE event_id = $1', [eventId]);
    await db.pool.query('DELETE FROM staff WHERE event_id = $1', [eventId]);
    await db.pool.query('DELETE FROM events_base WHERE admin_id = $1', [adminId]);
    await db.pool.query('DELETE FROM audit_logs WHERE user_id IN ($1, $2)', [adminId, staffId]);
    await db.pool.query('DELETE FROM users WHERE id IN ($1, $2)', [adminId, staffId]);
  });

  it('should prevent double check-in when multiple scanners scan the exact same QR concurrently', async () => {
    // 1. Create a paid registration directly in the database
    const regResult = await db.pool.query(
      `
        INSERT INTO registrations (
          event_id, full_name, email, qr_code, payment_status, ticket_type
        )
        VALUES ($1, 'John Doe', 'john.scan@test.com', NULL, 'paid', 'General')
        RETURNING id
      `,
      [eventId]
    );
    const regId = regResult.rows[0].id;
    const qrCode = generateQrPayload(eventId, regId, qrSecret);

    // 2. Simulate 10 simultaneous scan requests for the SAME QR CODE
    const requests = Array.from({ length: 10 }).map(() => {
      return request(app)
        .post(`/api/events/${eventId}/scanner/scan`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          code: qrCode
        });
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
  });
});
