import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import './setup.js';
import app from '../../src/app.js';
import db from './testDatabase.js';
import helpers from './helpers.js';

const { prepareDatabase, resetDatabase, seedBaseFixtures } = helpers;
const registrationDetails = {
  document_number: '12345678',
  emergency_contact_name: 'Test Contact',
  emergency_contact_phone: '+54 11 5555 1234',
  medical_allergies: 'None',
  medical_medication: 'None',
  medical_condition: 'None',
  password: 'TestPassword123!',
};
let fixtures;

beforeAll(async () => {
  expect(process.env.PAYMENTS_ENABLED).toBe('false');
  expect(process.env.MERCADOPAGO_ACCESS_TOKEN).toBeUndefined();
  expect(process.env.MERCADOPAGO_WEBHOOK_URL).toBeUndefined();
  prepareDatabase();
  fixtures = await seedBaseFixtures();
  await db.query(
    "UPDATE organizations SET active_plan_id = (SELECT id FROM plans WHERE plan_code = 'pro') WHERE id = $1",
    [fixtures.admin.organization_id],
  );
    await helpers.grantCurrentSubscription(fixtures.admin.organization_id);
});

afterAll(async () => {
  await resetDatabase();
  await db.pool.end();
});

describe('payments disabled', () => {
  it('keeps free event registration operational', async () => {
    const response = await request(app)
      .post('/api/public/events/' + fixtures.freeEvent.slug + '/registrations')
      .send({
        full_name: 'Free Guest',
        email: 'free.guest@example.test',
        phone: '+54 11 5555 1234',
        ticket_type: 'General',
        additional_data: registrationDetails,
      });
    expect(response.status).toBe(201);
    expect(response.body.data.registration.payment_status).toBe('paid');
  });

  it('rejects paid checkout without invoking Mercado Pago', async () => {
    const response = await request(app)
      .post('/api/public/events/' + fixtures.paidEvent.slug + '/registrations')
      .send({
        full_name: 'Paid Guest',
        email: 'paid.guest@example.test',
        phone: '+54 11 5555 1234',
        ticket_type: 'General',
        additional_data: registrationDetails,
      });
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('PAYMENTS_UNAVAILABLE');
  });

  it('does not process Mercado Pago webhooks and remains ready without MP', async () => {
    const webhook = await request(app)
      .post('/api/public/payments/mercadopago/webhook')
      .send({ data: { id: 'no-network-test-payment' } });
    expect(webhook.status).toBe(503);
    expect(webhook.body.error.code).toBe('PAYMENTS_UNAVAILABLE');

    const readiness = await request(app).get('/health/ready');
    expect(readiness.status).toBe(200);
    expect(readiness.body.checks.ready.status).toBe('up');
  });
});
