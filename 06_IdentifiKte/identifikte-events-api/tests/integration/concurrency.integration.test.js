import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import './setup.js';
import { createRequire } from 'node:module';
import app from '../../src/app.js';
import db from '../../src/config/database.js';
import helpers from './helpers.js';

const require = createRequire(import.meta.url);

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

beforeAll(() => {
  prepareDatabase();
});

beforeEach(async () => {
  await resetDatabase();
  fixtures = await seedBaseFixtures();
  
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
        additional_data: {},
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

  it('prevents overbooking during concurrent manual markPaid on refunded tickets', async () => {
    // Fill 1 spot
    await request(app)
      .post(`/api/public/events/${eventSlug}/registrations`)
      .send({ full_name: `Spot 1`, email: `spot1@example.com`, phone: '12345678', ticket_type: 'General', additional_data: {} });

    // Create 2 refunded/cancelled registrations
    const result1 = await db.query(
      `INSERT INTO registrations (event_id, full_name, email, payment_status, updated_at) VALUES ($1, 'Cancel 1', 'c1@test.com', 'refunded', NOW()) RETURNING id`, [eventId]
    );
    const result2 = await db.query(
      `INSERT INTO registrations (event_id, full_name, email, payment_status, updated_at) VALUES ($1, 'Cancel 2', 'c2@test.com', 'refunded', NOW()) RETURNING id`, [eventId]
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

    let successCount = 0;
    let soldOutCount = 0;

    responses.forEach(res => {
      if (res.status === 200) successCount++;
      if (res.status === 409 && res.body.error?.code === 'SOLD_OUT') soldOutCount++;
    });

    expect(successCount).toBe(1);
    expect(soldOutCount).toBe(1);
  });

  it('prevents double-entry during concurrent QR scans', async () => {
    const res = await request(app)
      .post(`/api/public/events/${eventSlug}/registrations`)
      .send({ full_name: `QR Scanner`, email: `qr@example.com`, phone: '12345678', ticket_type: 'General', additional_data: {} });
    
    const regId = res.body.data.registration?.id || res.body.data.id;

    const paidRes = await request(app)
      .post(`/api/events/${eventId}/registrations/${regId}/mark-paid`)
      .set(adminHeaders)
      .send({ notes: 'test' });
    
    const qrCode = paidRes.body.data.registration.qr_code;
    
    // Crear Staff
    const staffUser = await createUser({
      email: 'scanner_staff@example.com',
      password: 'Password123!',
      fullName: 'Scanner Staff',
      role: 'staff'
    });
    await db.query(
      `INSERT INTO staff (event_id, user_id, email, full_name, role) VALUES ($1, $2, $3, $4, 'checker')`,
      [eventId, staffUser.id, staffUser.email, staffUser.full_name]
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
  });
});
