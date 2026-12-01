import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import app from '../../src/app.js';
import db from './testDatabase.js';
import crypto from 'crypto';
import helpers from './helpers.js';

const { prepareDatabase, resetDatabase } = helpers;
const registrationDetails = {
  document_number: '12345678',
  emergency_contact_name: 'Test Contact',
  emergency_contact_phone: '+54 11 5555 0000',
  medical_allergies: 'Ninguna',
  medical_medication: 'Ninguna',
  medical_condition: 'Ninguna',
  password: 'TestPassword123!',
};

describe('Checkout Concurrency and Idempotency (Financial Grade)', () => {
  let eventId;
  let eventSlug;
  let organizationId;
  const adminId = 'a1b2c3d4-e5f6-7890-1234-56789abcdef0';

  beforeAll(async () => {
    prepareDatabase();
    await resetDatabase();
    const organization = await db.pool.query(
      `INSERT INTO organizations (name, active_plan_id)
       SELECT 'Checkout Concurrency Test', id FROM plans WHERE plan_code = 'pro'
       RETURNING id`
    );
    organizationId = organization.rows[0].id;
    await helpers.grantCurrentSubscription(organizationId);
    // Insert mock admin user
    await db.pool.query(
      `INSERT INTO users (id, full_name, email, password_hash, role, status, organization_id, email_verified_at)
       VALUES ($1, 'Admin Test', 'admin_checkout@test.com', 'hash', 'admin', 'active', $2, NOW())
       ON CONFLICT DO NOTHING`,
      [adminId, organizationId]
    );

    const slugSuffix = crypto.randomUUID().slice(0, 8);
    eventSlug = `concurrent-event-${slugSuffix}`;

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
        'Concurrent Event',
        eventSlug,
        JSON.stringify({ capacity: 5 }), // Only 5 spots available
        JSON.stringify({
          fields: [
            { id: 'full_name', key: 'full_name', type: 'text', required: true },
            { id: 'email', key: 'email', type: 'email', required: true },
            { id: 'phone', key: 'phone', type: 'text', required: false },
            { id: 'ticket_type', key: 'ticket_type', type: 'text', required: false }
          ]
        }),
        organizationId
      ]
    );

    eventId = result.rows[0].id;
    await db.pool.query(
      `INSERT INTO billing_details (organization_id, mp_user_id, mp_access_token)
       VALUES ($1, $2, $3)
       ON CONFLICT (organization_id) DO UPDATE
         SET mp_user_id = EXCLUDED.mp_user_id, mp_access_token = EXCLUDED.mp_access_token`,
      [organizationId, `checkout-seller-${organizationId}`, `checkout-token-${organizationId}`]
    );
  });

  afterAll(async () => {
    await resetDatabase();
    await db.pool.query('DELETE FROM organizations WHERE id = $1', [organizationId]);
  });

  it('should prevent overselling and pool exhaustion under high concurrency', async () => {
    // Fire 20 concurrent requests for an event with capacity 5
    // Each request simulates a different user trying to checkout at the exact same millisecond
    const requests = Array.from({ length: 20 }).map((_, i) => {
      return request(app)
        .post(`/api/public/events/${eventSlug}/registrations`)
        .send({
          full_name: `User ${i}`,
          email: `user${i}@test.com`,
          phone: '1234567890',
          ticket_type: 'General',
          additional_data: registrationDetails
        });
    });

    const responses = await Promise.all(requests);

    const successful = responses.filter(r => r.status === 201);
    const soldOut = responses.filter(r => r.status === 409 && r.body?.error?.code === 'SOLD_OUT');

    // Exactly 5 should succeed
    expect(successful.length).toBe(5);
    // Exactly 15 should receive SOLD_OUT
    expect(soldOut.length).toBe(15);

    const successfulRegistrationIds = successful.map((response) => response.body.data.registration.id);
    const checkoutLedger = await db.pool.query(
      `SELECT registration_id, organization_id, entry_type
       FROM financial_ledger_entries
       WHERE registration_id = ANY($1::uuid[])
       ORDER BY registration_id`,
      [successfulRegistrationIds]
    );
    expect(checkoutLedger.rows).toHaveLength(successfulRegistrationIds.length);
    expect(checkoutLedger.rows.every((row) =>
      row.organization_id === organizationId && row.entry_type === 'checkout_created'
    )).toBe(true);
  });

  it('should be idempotent: allow retrying a pending checkout without consuming double capacity or throwing unique violation', async () => {
    const email = 'idempotent@test.com';

    // First attempt
    const res1 = await request(app)
      .post(`/api/public/events/${eventSlug}/registrations`)
      .send({
        full_name: 'Idempotent User',
        email,
        phone: '1234567890',
        ticket_type: 'General',
        additional_data: registrationDetails
      });

    // We expect this to fail with SOLD_OUT because the previous test consumed all 5 spots!
    expect(res1.status).toBe(409);
    expect(res1.body?.error?.code).toBe('SOLD_OUT');

    // Let's manually increase capacity to 6 to test idempotency
    await db.pool.query(`UPDATE events SET settings = jsonb_set(settings, '{capacity}', '6') WHERE id = $1`, [eventId]);

    // Retry 1: Should succeed
    const res2 = await request(app)
      .post(`/api/public/events/${eventSlug}/registrations`)
      .send({
        full_name: 'Idempotent User',
        email,
        phone: '1234567890',
        ticket_type: 'General',
        additional_data: registrationDetails
      });

    expect(res2.status).toBe(201);
    const regId = res2.body?.data?.registration?.id;
    expect(regId).toBeDefined();

    // Since price is 0, it becomes 'paid' immediately in the new flow
    expect(res2.body?.data?.registration?.payment_status).toBe('paid');

    // Try again with the exact same email. It should now reject with ALREADY_PAID because it's paid.
    const res3 = await request(app)
      .post(`/api/public/events/${eventSlug}/registrations`)
      .send({
        full_name: 'Idempotent User',
        email,
        phone: '1234567890',
        ticket_type: 'General',
        additional_data: registrationDetails
      });

    expect(res3.status).toBe(409);
    expect(res3.body?.error?.code).toBe('ALREADY_PAID');
  });

  it('should allow upserting a pending registration if MercadoPago fails', async () => {
    // We need an event with price > 0 to trigger MercadoPago logic
    const slugSuffix = crypto.randomUUID().slice(0, 8);
    const paidEventSlug = `paid-event-${slugSuffix}`;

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
        'Paid Event',
        paidEventSlug,
        JSON.stringify({
          capacity: 10,
          price: 1000,
          payment_methods: { mercado_pago: { enabled: true, access_token: 'test-fixture-mp-token' } },
        }),
        JSON.stringify({
          fields: [
            { id: 'full_name', key: 'full_name', type: 'text', required: true },
            { id: 'email', key: 'email', type: 'email', required: true },
            { id: 'phone', key: 'phone', type: 'text', required: false },
            { id: 'ticket_type', key: 'ticket_type', type: 'text', required: false }
          ]
        }),
        organizationId
      ]
    );

    const paidEventId = result.rows[0].id;
    const email = 'pending_retry@test.com';

    // To mock MP failure, we can't easily do it here unless we mock mercadoPagoService.
    // Instead, we will simulate the DB state: insert a 'pending' registration.
    await db.pool.query(
      `INSERT INTO registrations_base (event_id, full_name, email, payment_status, ticket_type, additional_data, ticket_price, organization_id, updated_at)
       VALUES ($1, 'Pending User', $2, 'pending', 'General', '{}'::jsonb, 1000, $3, NOW() - INTERVAL '4 hours')`,
      [paidEventId, email, organizationId]
    );

    // Attempt to checkout again with the same email
    const res = await request(app)
      .post(`/api/public/events/${paidEventSlug}/registrations`)
      .send({
        full_name: 'Updated User Name',
        email,
        phone: '1234567890',
        ticket_type: 'VIP',
        additional_data: registrationDetails
      });

    // Should succeed because UPSERT handles it, returning 201 with the MP link
    expect(res.status).toBe(201);
    expect(res.body?.data?.registration?.full_name).toBe('Updated User Name');
    expect(res.body?.data?.registration?.payment_status).toBe('pending');
    
  });

  it('rejects an unrepresentable CLP checkout before consuming its coupon or writing a registration', async () => {
    await db.pool.query("UPDATE organizations SET currency = 'CLP' WHERE id = $1", [organizationId]);
    const suffix = crypto.randomUUID().slice(0, 8);
    const slug = `clp-precision-${suffix}`;
    const event = await db.pool.query(
      `INSERT INTO events (admin_id, superadmin_id, name, slug, status, start_date, end_date, settings, registration_form_schema, registration_mode, organization_id)
       VALUES ($1, $1, 'CLP precision validation', $2, 'active', NOW(), NOW() + INTERVAL '1 day', $3::jsonb, $4::jsonb, 'custom', $5)
       RETURNING id`,
      [adminId, slug, JSON.stringify({ capacity: 10, price: 100.49 }), JSON.stringify({ fields: [
        { id: 'full_name', key: 'full_name', type: 'text', required: true },
        { id: 'email', key: 'email', type: 'email', required: true },
        { id: 'phone', key: 'phone', type: 'text', required: false },
        { id: 'coupon_code', key: 'coupon_code', type: 'text', required: false },
      ] }), organizationId],
    );
    const coupon = await db.pool.query(
      `INSERT INTO event_coupons (event_id, code, discount_type, discount_value, usage_limit)
       VALUES ($1, 'PRECISION', 'fixed', 5, 1) RETURNING id`,
      [event.rows[0].id],
    );

    try {
      const response = await request(app).post(`/api/public/events/${slug}/registrations`).send({
        full_name: 'Synthetic Precision Check', email: `precision-${suffix}@example.test`, phone: '111',
        coupon_code: 'PRECISION', additional_data: registrationDetails,
      });
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('INVALID_CURRENCY_PRECISION');
      expect((await db.pool.query('SELECT times_used FROM event_coupons WHERE id = $1', [coupon.rows[0].id])).rows[0].times_used).toBe(0);
      expect((await db.pool.query('SELECT count(*)::int AS count FROM registrations_base WHERE event_id = $1', [event.rows[0].id])).rows[0].count).toBe(0);
    } finally {
      await db.pool.query('DELETE FROM events_base WHERE id = $1', [event.rows[0].id]);
      await db.pool.query("UPDATE organizations SET currency = 'ARS' WHERE id = $1", [organizationId]);
    }
  });
});
