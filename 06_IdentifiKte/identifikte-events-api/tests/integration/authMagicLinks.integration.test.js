import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import './setup.js';
import app from '../../src/app.js';
import database from './testDatabase.js';
import helpers from './helpers.js';

const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { MAGIC_LINK_SECRET } = require('../../src/config/env.js');
const { decrypt } = require('../../src/services/cryptoService.js');
const { createPersistedMagicLink } = require('../../src/services/magicLinkService.js');
const { buildRegistrationQrEmailHtml } = require('../../src/services/registrationEmail.js');

const { prepareDatabase, resetDatabase, seedBaseFixtures, createEvent } = helpers;
let fixtures;
const extraOrganizationIds = [];

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

const waitFor = async (fn) => {
  let lastError;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const result = await fn();
      if (result) return result;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  if (lastError) throw lastError;
  throw new Error('Timed out waiting for local integration state');
};

beforeAll(() => {
  helpers.assertTestDatabaseTarget();
  prepareDatabase();
});

beforeEach(async () => {
  await resetDatabase();
  fixtures = await seedBaseFixtures();
});

afterAll(async () => {
  await resetDatabase();
  if (extraOrganizationIds.length) {
    await database.query('DELETE FROM organizations WHERE id = ANY($1::uuid[])', [extraOrganizationIds]);
  }
  await database.pool.end();
});

describe('admin email verification context', () => {
  const setVerificationToken = async (userId, { token, expiresInSeconds }) => {
    await database.query(
      `UPDATE users
       SET email_verification_token_hash = $1,
           email_verification_expires_at = NOW() + ($2 * INTERVAL '1 second'),
           email_verified_at = NULL
       WHERE id = $3`,
      [sha256(token), expiresInSeconds, userId]
    );
  };

  it('verifies a valid token once and invalidates its stored hash', async () => {
    const token = crypto.randomBytes(32).toString('base64url');
    await setVerificationToken(fixtures.admin.id, { token, expiresInSeconds: 60 });
    const response = await request(app).post('/api/auth/email/verify').send({ token });
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    const audit = await waitFor(async () => {
      const result = await database.query(
        `SELECT id FROM audit_logs WHERE action = 'verify_email' AND entity = 'user' AND entity_id = $1`,
        [fixtures.admin.id]
      );
      return result.rows[0];
    });
    expect(audit.id).toBeTruthy();

    const user = await database.query(
      'SELECT email_verified_at, email_verification_token_hash, email_verification_expires_at FROM users WHERE id = $1',
      [fixtures.admin.id]
    );
    expect(user.rows[0].email_verified_at).toBeTruthy();
    expect(user.rows[0].email_verification_token_hash).toBeNull();
    expect(user.rows[0].email_verification_expires_at).toBeNull();

    const replay = await request(app).post('/api/auth/email/verify').send({ token });
    expect(replay.status).toBe(400);
    expect(replay.body.error.code).toBe('INVALID_TOKEN');
  });

  it('rejects invalid and expired tokens without modifying another organization user', async () => {
    const organization = await database.query(
      `INSERT INTO organizations (name, active_plan_id)
       SELECT 'Second auth tenant', id FROM plans WHERE plan_code = 'standard'
       RETURNING id`
    );
    extraOrganizationIds.push(organization.rows[0].id);
    const secondUser = await helpers.createUser({
      email: 'second-tenant-verify@example.test',
      password: fixtures.password,
      fullName: 'Second Tenant',
      role: 'admin',
      organizationId: organization.rows[0].id,
      emailVerifiedAt: null,
    });
    const token = crypto.randomBytes(32).toString('base64url');
    await setVerificationToken(fixtures.admin.id, { token, expiresInSeconds: -60 });

    const invalid = await request(app).post('/api/auth/email/verify').send({ token: 'not-the-token' });
    const expired = await request(app).post('/api/auth/email/verify').send({ token });
    expect(invalid.status).toBe(400);
    expect(expired.status).toBe(400);
    expect(expired.body.error.code).toBe('INVALID_TOKEN');

    const users = await database.query(
      'SELECT id, email_verified_at FROM users WHERE id = ANY($1::uuid[])',
      [[fixtures.admin.id, secondUser.id]]
    );
    expect(users.rows.every((user) => !user.email_verified_at)).toBe(true);
  });

  it('resends through the transaction outbox and keeps unknown-email responses indistinguishable', async () => {
    await database.query('UPDATE users SET email_verified_at = NULL WHERE id = $1', [fixtures.admin.id]);
    const known = await request(app).post('/api/auth/email/resend').send({ email: fixtures.admin.email });
    expect(known.status).toBe(200);
    expect(known.body).toEqual({ success: true, message: 'Si el correo existe y requiere verificación, se ha enviado un enlace.' });

    const job = await waitFor(async () => {
      const result = await database.query(
        `SELECT payload FROM email_jobs WHERE job_type = 'email_verification' AND recipient_email = $1 ORDER BY created_at DESC LIMIT 1`,
        [fixtures.admin.email]
      );
      return result.rows[0];
    });
    const user = await database.query('SELECT email_verification_token_hash FROM users WHERE id = $1', [fixtures.admin.id]);
    const verifyUrl = decrypt(job.payload.encryptedVerifyUrl);
    const token = new URL(verifyUrl).searchParams.get('token');
    expect(user.rows[0].email_verification_token_hash).toBe(sha256(token));
    expect(JSON.stringify(job.payload)).not.toContain(token);

    const jobsBeforeUnknown = await database.query('SELECT count(*)::int AS count FROM email_jobs WHERE job_type = $1', ['email_verification']);
    const unknown = await request(app).post('/api/auth/email/resend').send({ email: 'nobody@example.test' });
    const jobsAfterUnknown = await database.query('SELECT count(*)::int AS count FROM email_jobs WHERE job_type = $1', ['email_verification']);
    expect(unknown.status).toBe(200);
    expect(unknown.body).toEqual(known.body);
    expect(jobsAfterUnknown.rows[0].count).toBe(jobsBeforeUnknown.rows[0].count);
  });

  it('applies a pending email change and consumes its verification token transactionally', async () => {
    const token = crypto.randomBytes(32).toString('base64url');
    await database.query(
      `UPDATE users SET pending_email = $1, email_verification_token_hash = $2,
       email_verification_expires_at = NOW() + INTERVAL '1 hour' WHERE id = $3`,
      ['admin-renamed@example.test', sha256(token), fixtures.admin.id]
    );
    const response = await request(app).post('/api/auth/email/verify').send({ token });
    expect(response.status).toBe(200);
    const updated = await database.query(
      `SELECT email, pending_email, email_verification_token_hash, email_verified_at
       FROM users WHERE id = $1`,
      [fixtures.admin.id]
    );
    expect(updated.rows[0]).toMatchObject({ email: 'admin-renamed@example.test', pending_email: null, email_verification_token_hash: null });
    expect(updated.rows[0].email_verified_at).toBeTruthy();
  });
});

describe('attendee magic-link transaction and consumption', () => {
  const createAttendee = async (email) => {
    const result = await database.query(
      `INSERT INTO attendees (email, full_name, password_hash)
       VALUES ($1, 'Magic Link Fixture', 'not-used') RETURNING id, email, full_name`,
      [email]
    );
    return result.rows[0];
  };

  it('starts the public transaction before lookup, queues an encrypted link, and consumes it once', async () => {
    const attendee = await createAttendee('magic-request@example.test');
    const response = await request(app).post('/api/attendee/auth/request-magic-link').send({ email: attendee.email });
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    const unknownResponse = await request(app).post('/api/attendee/auth/request-magic-link').send({ email: 'unknown-magic@example.test' });
    expect({ status: unknownResponse.status, body: unknownResponse.body, contentType: unknownResponse.headers['content-type'] }).toEqual({
      status: response.status,
      body: response.body,
      contentType: response.headers['content-type'],
    });

    const job = await waitFor(async () => {
      const result = await database.query(
        `SELECT payload FROM email_jobs WHERE job_type = 'magic_link' AND recipient_email = $1 ORDER BY created_at DESC LIMIT 1`,
        [attendee.email]
      );
      return result.rows[0];
    });
    const token = decrypt(job.payload.encryptedToken);
    const stored = await database.query('SELECT token_hash, attendee_id, expires_at FROM magic_link_tokens');
    expect(stored.rows).toHaveLength(1);
    expect(stored.rows[0].token_hash).toBe(sha256(token));
    expect(stored.rows[0].attendee_id).toBe(attendee.id);
    expect(new Date(stored.rows[0].expires_at).getTime()).toBeGreaterThan(Date.now());
    expect(JSON.stringify(job.payload)).not.toContain(token);
    expect((await database.query(
      `SELECT count(*)::int AS count FROM email_jobs WHERE job_type = 'magic_link' AND recipient_email = $1`,
      ['unknown-magic@example.test']
    )).rows[0].count).toBe(0);

    const login = await request(app).post('/api/attendee/auth/magic-login').send({ token });
    expect(login.status).toBe(200);
    expect(login.body.data.user.id).toBe(attendee.id);
    expect((await database.query('SELECT count(*)::int AS count FROM attendee_refresh_sessions WHERE attendee_id = $1', [attendee.id])).rows[0].count).toBe(1);

    const replay = await request(app).post('/api/attendee/auth/magic-login').send({ token });
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('INVALID_MAGIC_LINK');

    const formerStatelessToken = jwt.sign(
      { email: attendee.email, type: 'magic_link' },
      MAGIC_LINK_SECRET,
      { expiresIn: '15m', jwtid: crypto.randomUUID() }
    );
    const stateless = await request(app).post('/api/attendee/auth/magic-login').send({ token: formerStatelessToken });
    expect(stateless.status).toBe(401);
    expect(stateless.body.error.code).toBe('INVALID_MAGIC_LINK');
  });

  it('rejects expired links, prevents concurrent replay, and scopes each token to its attendee', async () => {
    const first = await createAttendee('magic-first@example.test');
    const second = await createAttendee('magic-second@example.test');
    let expiredToken;
    let liveToken;
    await database.withPublicTransaction(async (client) => {
      const expired = await createPersistedMagicLink({ client, attendeeId: first.id });
      expiredToken = expired.token;
      await client.query('UPDATE magic_link_tokens SET expires_at = NOW() - INTERVAL \'1 second\' WHERE token_hash = $1', [expired.tokenHash]);
      liveToken = (await createPersistedMagicLink({ client, attendeeId: second.id })).token;
    });

    const expiredResponse = await request(app).post('/api/attendee/auth/magic-login').send({ token: expiredToken });
    expect(expiredResponse.status).toBe(401);

    const concurrent = await Promise.all([
      request(app).post('/api/attendee/auth/magic-login').send({ token: liveToken }),
      request(app).post('/api/attendee/auth/magic-login').send({ token: liveToken }),
    ]);
    expect(concurrent.map((result) => result.status).sort()).toEqual([200, 401]);
    expect(concurrent.find((result) => result.status === 200).body.data.user.id).toBe(second.id);
    expect((await database.query('SELECT count(*)::int AS count FROM attendee_refresh_sessions WHERE attendee_id = $1', [first.id])).rows[0].count).toBe(0);
    expect((await database.query('SELECT count(*)::int AS count FROM attendee_refresh_sessions WHERE attendee_id = $1', [second.id])).rows[0].count).toBe(1);
  });

  it('does not leave a token row when its same-transaction outbox write fails', async () => {
    const attendee = await createAttendee('magic-rollback@example.test');
    let tokenHash;
    await expect(database.withPublicTransaction(async (client) => {
      const link = await createPersistedMagicLink({ client, attendeeId: attendee.id });
      tokenHash = link.tokenHash;
      await client.query(
        `INSERT INTO email_jobs (job_type, recipient_email, payload, status, attempts, max_attempts, available_at, organization_id)
         VALUES ('invalid_test_job', $1, $2::jsonb, 'pending', 0, 1, NOW(), $3)`,
        [attendee.email, '{invalid-json', '00000000-0000-0000-0000-000000000001']
      );
    })).rejects.toBeTruthy();

    const token = await database.query('SELECT token_hash FROM magic_link_tokens WHERE token_hash = $1', [tokenHash]);
    expect(token.rows).toHaveLength(0);
  });

  it('uses the persisted token mechanism for a free checkout CTA and consumes it through magic-login', async () => {
    await database.query(
      `UPDATE organizations SET active_plan_id = (SELECT id FROM plans WHERE plan_code = 'pro') WHERE id = $1`,
      [fixtures.admin.organization_id]
    );
    await helpers.grantCurrentSubscription(fixtures.admin.organization_id);
    const event = await createEvent({
      superadminId: fixtures.superadmin.id,
      adminId: fixtures.admin.id,
      organizationId: fixtures.admin.organization_id,
      name: 'Magic checkout event',
      slug: 'magic-checkout-event',
      price: 0,
    });
    const { DEFAULT_REGISTRATION_FORM_SCHEMA } = require('../../src/services/registrationFormSchema.js');
    await database.query(
      'UPDATE events SET registration_form_schema = $1::jsonb, registration_mode = \'full\' WHERE id = $2',
      [JSON.stringify(DEFAULT_REGISTRATION_FORM_SCHEMA), event.id]
    );

    const checkout = await request(app).post(`/api/public/events/${event.slug}/registrations`).send({
      full_name: 'Checkout Guest',
      email: 'checkout-magic@example.test',
      phone: '+54 11 5555 1000',
      ticket_type: 'General',
      additional_data: {
        document_number: '12345678',
        emergency_contact_name: 'Fixture Contact',
        emergency_contact_phone: '+54 11 5555 1001',
        medical_allergies: 'None',
        medical_medication: 'None',
        medical_condition: 'None',
        password: 'FixturePassword123!',
      },
    });
    expect(checkout.status).toBe(201);
    expect(checkout.body.data.registration.payment_status).toBe('paid');

    const job = await database.query(
      `SELECT payload FROM email_jobs WHERE job_type = 'registration_qr' AND recipient_email = $1 ORDER BY created_at DESC LIMIT 1`,
      ['checkout-magic@example.test']
    );
    expect(job.rows).toHaveLength(1);
    const payload = job.rows[0].payload;
    expect(payload.encryptedMagicToken).toBeTruthy();
    const token = decrypt(payload.encryptedMagicToken);
    expect(JSON.stringify(payload)).not.toContain(token);
    const html = buildRegistrationQrEmailHtml({ ...payload, magicToken: token });
    expect(html).toContain(`/magic-login?token=${token}`);
    const storedHash = await database.query('SELECT token_hash, attendee_id FROM magic_link_tokens');
    expect(storedHash.rows).toHaveLength(1);
    expect(storedHash.rows[0].token_hash).toBe(sha256(token));

    const login = await request(app).post('/api/attendee/auth/magic-login').send({ token });
    expect(login.status).toBe(200);
    expect(login.body.data.user.email).toBe('checkout-magic@example.test');
    const replay = await request(app).post('/api/attendee/auth/magic-login').send({ token });
    expect(replay.status).toBe(401);
  });
});
