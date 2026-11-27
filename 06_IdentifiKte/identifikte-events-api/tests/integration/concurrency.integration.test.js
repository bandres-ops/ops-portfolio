import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import './setup.js';
import { createRequire } from 'node:module';
import app from '../../src/app.js';
import db from './testDatabase.js';
import helpers from './helpers.js';

const require = createRequire(import.meta.url);
const { logger } = require('../../src/config/logger.js');

const {
  prepareDatabase,
  resetDatabase,
  seedBaseFixtures,
  createUser,
  createEvent,
  authHeaders,
} = helpers;

let fixtures;
let adminHeaders;
let eventId;
let eventSlug;
const registrationDetails = {
  document_number: '12345678',
  emergency_contact_name: 'Test Contact',
  emergency_contact_phone: '+54 11 5555 0000',
  medical_allergies: 'Ninguna',
  medical_medication: 'Ninguna',
  medical_condition: 'Ninguna',
  password: 'TestPassword123!',
};

beforeAll(() => {
  prepareDatabase();
});

beforeEach(async () => {
  await resetDatabase();
  fixtures = await seedBaseFixtures();
  // These scenarios exercise paid checkout and rely on an effective plan fee.
  await db.query(
    `UPDATE organizations
       SET active_plan_id = (SELECT id FROM plans WHERE plan_code = 'pro')
     WHERE id = $1`,
    [fixtures.admin.organization_id]
  );
  
  // Login to get token
  const login = await request(app).post('/api/auth/login').send({
    email: fixtures.superadmin.email,
    password: 'Password123!',
  });
  
  adminHeaders = authHeaders(login.body.data.accessToken);
  
  const event = await createEvent({
    name: 'Concurrency Test Event',
    slug: 'concurrency-test-event',
    capacity: 2,
    price: 100,
    superadminId: fixtures.superadmin.id,
    adminId: fixtures.admin.id,
  });
  
  eventId = event.id;
  eventSlug = event.slug;
  await db.pool.query(
    `UPDATE events SET settings = jsonb_set(
       settings,
       '{payment_methods}',
       COALESCE(settings->'payment_methods', '{}'::jsonb) || jsonb_build_object(
         'mercado_pago', '{"enabled":true,"access_token":"test-fixture-mp-token"}'::jsonb
       ),
       true
     ) WHERE id = $1`,
    [eventId]
  );
  await db.query(
    `INSERT INTO billing_details (organization_id, mp_user_id, mp_access_token)
     SELECT organization_id, $2, $3 FROM events_base WHERE id = $1
     ON CONFLICT (organization_id) DO UPDATE
       SET mp_user_id = EXCLUDED.mp_user_id, mp_access_token = EXCLUDED.mp_access_token`,
    [eventId, `concurrency-seller-${eventId}`, `concurrency-token-${eventId}`]
  );
});

afterAll(async () => {
  await db.pool.end();
});

describe('Concurrency and Race Conditions (Capacity)', () => {
  
  it('prevents overbooking during concurrent checkout registrations', async () => {
    const makeCheckoutRequest = (i) => request(app)
      .post(`/api/public/events/${eventSlug}/registrations`)
      .send({
        full_name: `Test User ${i}`,
        email: `test${i}@example.com`,
        phone: '123456789',
        ticket_type: 'General',
        additional_data: registrationDetails,
      });

    // Fire 3 simultaneous checkout requests for an event with capacity 2
    const responses = await Promise.all([
      makeCheckoutRequest(1),
      makeCheckoutRequest(2),
      makeCheckoutRequest(3)
    ]);

    let successCount = 0;
    let soldOutCount = 0;

    responses.forEach(res => {
      if (res.status === 201) successCount++;
      if (res.status === 409 && res.body.error?.code === 'SOLD_OUT') soldOutCount++;
    });

    expect(successCount).toBe(2);
    expect(soldOutCount).toBe(1);

    // Verify DB
    const dbCount = await db.query(`SELECT COUNT(*) FROM registrations WHERE event_id = $1 AND payment_status = 'pending'`, [eventId]);
    expect(Number(dbCount.rows[0].count)).toBe(2);
  });

  it('does not revive terminal refunded tickets during concurrent manual markPaid', async () => {
    // Fill 1 spot
    await request(app)
      .post(`/api/public/events/${eventSlug}/registrations`)
      .send({ full_name: `Spot 1`, email: `spot1@example.com`, phone: '12345678', ticket_type: 'General', additional_data: registrationDetails });

    // Create 2 refunded/cancelled registrations
    const result1 = await db.query(
      `INSERT INTO registrations_base (event_id, full_name, email, payment_status, ticket_type, organization_id, updated_at) VALUES ($1, 'Cancel 1', 'c1@test.com', 'refunded', 'General', $2, NOW()) RETURNING id`, [eventId, fixtures.admin.organization_id]
    );
    const result2 = await db.query(
      `INSERT INTO registrations_base (event_id, full_name, email, payment_status, ticket_type, organization_id, updated_at) VALUES ($1, 'Cancel 2', 'c2@test.com', 'refunded', 'General', $2, NOW()) RETURNING id`, [eventId, fixtures.admin.organization_id]
    );

    const reg1Id = result1.rows[0].id;
    const reg2Id = result2.rows[0].id;

    // Both try to be marked as paid concurrently (only 1 spot left)
    const makeMarkPaidRequest = (id) => request(app)
      .post(`/api/events/${eventId}/registrations/${id}/mark-paid`)
      .set(adminHeaders)
      .send({ notes: 'Concurrently marking paid' });

    const responses = await Promise.all([
      makeMarkPaidRequest(reg1Id),
      makeMarkPaidRequest(reg2Id)
    ]);

    expect(responses.map((res) => [res.status, res.body.error?.code])).toEqual([
      [409, 'TERMINAL_REGISTRATION_STATUS'],
      [409, 'TERMINAL_REGISTRATION_STATUS'],
    ]);
    const finalRows = await db.query(
      `SELECT id, payment_status FROM registrations_base WHERE id = ANY($1::uuid[]) ORDER BY id`,
      [[reg1Id, reg2Id]]
    );
    expect(finalRows.rows).toHaveLength(2);
    expect(finalRows.rows.every((row) => row.payment_status === 'refunded')).toBe(true);
  });

  it('prevents double-entry during concurrent QR scans', async () => {
    const res = await request(app)
      .post(`/api/public/events/${eventSlug}/registrations`)
      .send({ full_name: `QR Scanner`, email: `qr@example.com`, phone: '12345678', ticket_type: 'General', additional_data: registrationDetails });
    
    const regId = res.body.data.registration?.id || res.body.data.id;

    const paidRes = await request(app)
      .post(`/api/events/${eventId}/registrations/${regId}/mark-paid`)
      .set(adminHeaders)
      .send({ notes: 'test' });
    
    expect(paidRes.body.data.registration.qr_code).toBeTruthy();
    // Concurrent event entry uses a permanent credential, never the email's kit QR.
    const linked = await db.query('SELECT participant_profile_id FROM registrations_base WHERE id=$1', [regId]);
    const organizer = await request(app).post('/api/auth/login').send({
      email: fixtures.admin.email, password: fixtures.password,
    });
    const issued = await request(app)
      .post(`/api/organization/participant-profiles/${linked.rows[0].participant_profile_id}/credentials`)
      .set(authHeaders(organizer.body.data.accessToken)).send({});
    expect(issued.status).toBe(201);
    const qrCode = issued.body.data.qrPayload;
    
    // Crear Staff
    const staffUser = await createUser({
      email: 'scanner_staff@example.com',
      password: 'Password123!',
      fullName: 'Scanner Staff',
      role: 'staff',
      organizationId: fixtures.admin.organization_id,
    });
    await db.query(
      `INSERT INTO staff (event_id, user_id, email, full_name, role, organization_id) VALUES ($1, $2, $3, $4, 'checker', $5)`,
      [eventId, staffUser.id, staffUser.email, staffUser.full_name, fixtures.admin.organization_id]
    );
    const staffLogin = await request(app).post('/api/auth/login').send({
      email: 'scanner_staff@example.com',
      password: 'Password123!',
    });
    const staffHeaders = authHeaders(staffLogin.body.data.accessToken);

    const makeScanRequest = () => request(app)
      .post(`/api/events/${eventId}/scanner/scan`)
      .set(staffHeaders)
      .send({ code: qrCode });

    const auditWriteError = vi.spyOn(logger, 'error').mockImplementation(() => logger);
    try {
      const responses = await Promise.all([
        makeScanRequest(),
        makeScanRequest(),
        makeScanRequest()
      ]);

      let successCount = 0;
      let alreadyScannedCount = 0;

      responses.forEach(r => {
        if (r.status === 200 && r.body.data?.status === 'valid') successCount++;
        if (r.status === 200 && r.body.data?.status === 'already_used') alreadyScannedCount++;
      });

      expect(successCount).toBe(1);
      expect(alreadyScannedCount).toBe(2);

      let auditRows;
      await vi.waitFor(async () => {
        const result = await db.query(
          `SELECT action, entity, entity_id, event_id, user_id, role,
                  organization_id, details
           FROM audit_logs WHERE action = 'checkin_qr' AND event_id = $1`,
          [eventId]
        );
        auditRows = result.rows;
        if (auditRows.length !== 3) throw new Error('QR audit writes have not all settled');
      }, { timeout: 1500, interval: 20 });

      const persistedCheckin = auditRows.find((row) => row.entity_id === regId);
      expect(persistedCheckin).toMatchObject({
        action: 'checkin_qr',
        entity: 'registration',
        event_id: eventId,
        user_id: staffUser.id,
        role: 'staff',
        organization_id: fixtures.admin.organization_id,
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
