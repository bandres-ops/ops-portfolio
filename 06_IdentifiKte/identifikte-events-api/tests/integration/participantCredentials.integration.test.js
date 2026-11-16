import request from 'supertest';
import crypto from 'node:crypto';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import db from '../../src/config/database.js';
import helpers from './helpers.js';
import testDb from './testDatabase.js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { generateQrPayload } = require('../../src/services/qrCrypto.js');
const { prepareDatabase, resetDatabase, seedBaseFixtures, createUser, createEvent } = helpers;
const PASSWORD = 'Password123!';

describe('Permanent participant credentials and dual scanner', () => {
  let fixtures;
  let adminToken;
  let staffToken;
  let eventId;
  let organizationId;

  const createProfile = async (name = 'Juan Pérez') => {
    const identity = await testDb.pool.query(
      `INSERT INTO participant_identities (created_in_organization_id) VALUES ($1) RETURNING id`,
      [organizationId],
    );
    const profile = await testDb.pool.query(
      `INSERT INTO organization_participant_profiles (organization_id, participant_identity_id, full_name)
       VALUES ($1, $2, $3) RETURNING id, participant_identity_id`,
      [organizationId, identity.rows[0].id, name],
    );
    return profile.rows[0];
  };

  const createLinkedRegistration = async (profileId, email, paymentStatus = 'paid') => {
    const result = await testDb.pool.query(
      `INSERT INTO registrations (event_id, full_name, email, phone, ticket_type, ticket_price,
                                 payment_status, additional_data, organization_id)
       VALUES ($1, 'Juan Pérez', $2, '+54 11 5555 5555', 'General', 1500, $3, '{}'::jsonb, $4)
       RETURNING *`,
      [eventId, email, paymentStatus, organizationId],
    );
    const registration = result.rows[0];
    await testDb.pool.query(
      `UPDATE registrations_base SET participant_profile_id = $1 WHERE id = $2`,
      [profileId, registration.id],
    );
    return registration;
  };

  const createRegistrationFixture = async ({ targetEventId = eventId, email, fullName, paymentStatus = 'paid' }) => {
    const result = await testDb.pool.query(
      `INSERT INTO registrations (event_id, full_name, email, phone, ticket_type, ticket_price,
                                 payment_status, additional_data, organization_id)
       VALUES ($1, $2, $3, '+54 11 5555 5555', 'General', 1500, $4, '{}'::jsonb, $5)
       RETURNING *`,
      [targetEventId, fullName, email, paymentStatus, organizationId],
    );
    return result.rows[0];
  };

  const issue = async (profileId) => request(app)
    .post(`/api/organization/participant-profiles/${profileId}/credentials`)
    .set('Authorization', `Bearer ${adminToken}`)
    .send({});

  const scan = async (targetEventId, code, token = staffToken, extra = {}) => request(app)
    .post(`/api/events/${targetEventId}/scanner/scan`)
    .set('Authorization', `Bearer ${token}`)
    .send({ code, ...extra });

  beforeAll(async () => {
    prepareDatabase();
    await resetDatabase();
    fixtures = await seedBaseFixtures();
    organizationId = fixtures.admin.organization_id;
    eventId = fixtures.paidEvent.id;
    const [adminLogin, staffLogin] = await Promise.all([
      request(app).post('/api/auth/login').send({ email: fixtures.admin.email, password: PASSWORD }),
      request(app).post('/api/auth/login').send({ email: fixtures.staffUser.email, password: PASSWORD }),
    ]);
    adminToken = adminLogin.body.data.accessToken;
    staffToken = staffLogin.body.data.accessToken;
    expect(adminToken).toBeTruthy();
    expect(staffToken).toBeTruthy();
  });

  afterAll(async () => {
    await resetDatabase();
    await db.pool.end();
  });

  it('issues one-time p1, stores only SHA-256, and never returns token from listing', async () => {
    const profile = await createProfile();
    const response = await issue(profile.id);
    expect(response.status).toBe(201);
    const { credential, qrPayload } = response.body.data;
    expect(qrPayload).toMatch(/^identifikte:idk:p1:[0-9a-f]{64}$/);
    const token = qrPayload.split(':').at(-1);
    const stored = await testDb.pool.query(
      `SELECT token_hash, status FROM participant_credentials WHERE id = $1`,
      [credential.id],
    );
    expect(stored.rows[0]).toMatchObject({ token_hash: crypto.createHash('sha256').update(token).digest('hex'), status: 'active' });
    expect(JSON.stringify(stored.rows[0])).not.toContain(token);
    const listed = await request(app)
      .get(`/api/organization/participant-profiles/${profile.id}/credentials`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listed.status).toBe(200);
    expect(JSON.stringify(listed.body)).not.toContain(token);
  });

  it('creates a permanent profile through manual registration and keeps it linked to that registration', async () => {
    const created = await request(app)
      .post(`/api/events/${eventId}/registrations/manual`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullName: 'Inscripción Manual Fase 2',
        email: 'manual-phase2@example.test',
        phone: '+54 11 4000 0000',
        ticketType: 'General',
        classification: 'PAID_MANUAL',
        paymentMethod: 'cash',
        reason: 'OTRO',
        amount: 1500,
        additionalData: { document_number: 'MANUAL-FASE2-001' },
      });
    expect(created.status).toBe(201);

    const linked = await testDb.pool.query(
      `SELECT r.participant_profile_id, p.organization_id, p.full_name, i.id AS identity_id
       FROM registrations_base r
       JOIN organization_participant_profiles p ON p.id = r.participant_profile_id
       JOIN participant_identities i ON i.id = p.participant_identity_id
       WHERE r.id = $1 AND r.event_id = $2`,
      [created.body.data.registration.id, eventId],
    );
    expect(linked.rows).toHaveLength(1);
    expect(linked.rows[0]).toMatchObject({ organization_id: organizationId, full_name: 'Inscripción Manual Fase 2' });
    expect(linked.rows[0].identity_id).toBeTruthy();
  });

  it('imports registrations with explicit organization profiles and does not associate across tenants', async () => {
    const imported = await request(app)
      .post(`/api/events/${eventId}/imports/registrations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from('full_name,email,phone,ticket_type,ticket_price,payment_status\nImport Fase 2,import-phase2@example.test,+541140000001,General,1500,paid\n'), 'participants.csv');
    expect(imported.status, JSON.stringify(imported.body)).toBe(200);
    expect(imported.body.data.imported).toBe(1);

    const linked = await testDb.pool.query(
      `SELECT r.participant_profile_id, p.organization_id, p.full_name, i.id AS identity_id
       FROM registrations_base r
       JOIN organization_participant_profiles p ON p.id = r.participant_profile_id
       JOIN participant_identities i ON i.id = p.participant_identity_id
       WHERE r.event_id = $1 AND r.email = $2`,
      [eventId, 'import-phase2@example.test'],
    );
    expect(linked.rows).toHaveLength(1);
    expect(linked.rows[0]).toMatchObject({ organization_id: organizationId, full_name: 'Import Fase 2' });

    const updated = await request(app)
      .post(`/api/events/${eventId}/imports/registrations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from('full_name,email,phone,ticket_type,ticket_price,payment_status\nImport Fase 2 Actualizado,import-phase2@example.test,+541140000001,General,1500,paid\n'), 'participants.csv');
    expect(updated.status, JSON.stringify(updated.body)).toBe(200);
    expect(updated.body.data.updated).toBe(1);
    const stableProfile = await testDb.pool.query(
      `SELECT r.participant_profile_id, p.full_name, MIN(i.id::text) AS identity_id, COUNT(i.id)::int AS identity_count
       FROM registrations_base r
       JOIN organization_participant_profiles p ON p.id = r.participant_profile_id
       JOIN participant_identities i ON i.id = p.participant_identity_id
       WHERE r.event_id = $1 AND r.email = $2
       GROUP BY r.participant_profile_id, p.full_name`,
      [eventId, 'import-phase2@example.test'],
    );
    expect(stableProfile.rows).toHaveLength(1);
    expect(stableProfile.rows[0]).toMatchObject({
      participant_profile_id: linked.rows[0].participant_profile_id,
      identity_id: linked.rows[0].identity_id,
      full_name: 'Import Fase 2 Actualizado',
      identity_count: 1,
    });

    const historical = await createRegistrationFixture({ fullName: 'Histórico sin perfil', email: 'legacy-import@example.test' });
    const legacyQr = 'idk:v1:historical-qr-remains-byte-for-byte';
    await testDb.pool.query('UPDATE registrations_base SET qr_code = $1 WHERE id = $2', [legacyQr, historical.id]);
    const identitiesBeforeHistoricalImport = await testDb.pool.query(
      'SELECT COUNT(*)::int AS count FROM participant_identities WHERE created_in_organization_id = $1', [organizationId],
    );
    const historicalImport = await request(app)
      .post(`/api/events/${eventId}/imports/registrations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from('full_name,email,phone,ticket_type,ticket_price,payment_status\nReimportado,legacy-import@example.test,+541140000002,General,1500,paid\n'), 'participants.csv');
    expect(historicalImport.status, JSON.stringify(historicalImport.body)).toBe(200);
    const preserved = await testDb.pool.query(
      'SELECT participant_profile_id, qr_code FROM registrations_base WHERE id = $1', [historical.id],
    );
    expect(preserved.rows[0]).toEqual({ participant_profile_id: null, qr_code: legacyQr });
    const identitiesAfterHistoricalImport = await testDb.pool.query(
      'SELECT COUNT(*)::int AS count FROM participant_identities WHERE created_in_organization_id = $1', [organizationId],
    );
    expect(identitiesAfterHistoricalImport.rows[0].count).toBe(identitiesBeforeHistoricalImport.rows[0].count);
  });

  it('rejects a second normal physical issuance and serializes concurrent issuance in PostgreSQL', async () => {
    const profile = await createProfile('Emisión Concurrente');
    const results = await Promise.all([issue(profile.id), issue(profile.id)]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    const active = await testDb.pool.query(
      `SELECT COUNT(*)::int AS count FROM participant_credentials
       WHERE organization_id = $1 AND participant_profile_id = $2
         AND credential_type = 'physical' AND status = 'active'`,
      [organizationId, profile.id],
    );
    expect(active.rows[0].count).toBe(1);
  });

  it('reissues transactionally, revokes old p1, preserves profile and registrations, and check-in remains on registration', async () => {
    const profile = await createProfile();
    const registration = await createLinkedRegistration(profile.id, 'permanent-main@example.test');
    const first = await issue(profile.id);
    expect(first.status).toBe(201);
    const qrA = first.body.data.qrPayload;
    const reissued = await request(app)
      .post(`/api/organization/participant-profiles/${profile.id}/credentials/reissue`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Carnet extraviado' });
    expect(reissued.status).toBe(201);
    const qrB = reissued.body.data.qrPayload;
    expect(qrB).not.toBe(qrA);
    expect((await scan(eventId, qrA)).body.data.status).toBe('invalid');

    const scans = await Promise.all(Array.from({ length: 10 }, () => scan(eventId, qrB)));
    expect(scans.filter((result) => result.body?.data?.status === 'valid')).toHaveLength(1);
    expect(scans.filter((result) => result.body?.data?.status === 'already_used')).toHaveLength(9);
    const sequentialRepeat = await scan(eventId, qrB);
    expect(sequentialRepeat.body.data.status).toBe('already_used');
    expect(scans.find((result) => result.body?.data?.status === 'valid')?.body.data.registration.email).toBeUndefined();

    const state = await testDb.pool.query(
      `SELECT i.id AS identity_id, p.id AS profile_id, r.id AS registration_id,
              r.checked_in, COUNT(c.id)::int AS credential_count,
              COUNT(c.id) FILTER (WHERE c.status = 'active' AND c.credential_type = 'physical')::int AS active_physical
       FROM organization_participant_profiles p
       JOIN participant_identities i ON i.id = p.participant_identity_id
       JOIN registrations_base r ON r.participant_profile_id = p.id
       LEFT JOIN participant_credentials c ON c.participant_profile_id = p.id
       WHERE p.id = $1 AND r.id = $2
       GROUP BY i.id, p.id, r.id`,
      [profile.id, registration.id],
    );
    expect(state.rows[0]).toMatchObject({ profile_id: profile.id, registration_id: registration.id, checked_in: true, credential_count: 2, active_physical: 1 });
  });

  it('serializes concurrent reissues with one active physical credential and preserves prior credential history', async () => {
    const profile = await createProfile('Reemisión Concurrente');
    const initial = await issue(profile.id);
    expect(initial.status).toBe(201);
    const responses = await Promise.all([1, 2].map(() => request(app)
      .post(`/api/organization/participant-profiles/${profile.id}/credentials/reissue`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Prueba concurrente' })));
    expect(responses.map((response) => response.status)).toEqual([201, 201]);
    const state = await testDb.pool.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status = 'active' AND credential_type = 'physical')::int AS active
       FROM participant_credentials WHERE organization_id = $1 AND participant_profile_id = $2`,
      [organizationId, profile.id],
    );
    expect(state.rows[0]).toEqual({ total: 3, active: 1 });
  });

  it('rejects a valid participant credential without an event registration', async () => {
    const profile = await createProfile('Sin inscripción');
    const credential = await issue(profile.id);
    const result = await scan(eventId, credential.body.data.qrPayload);
    expect(result.body.data.status).toBe('no_registration');
    expect(result.body.data.message).toContain('sin inscripción para este evento');
    expect(result.body.data.participant.full_name).toBe('Sin inscripción');
  });

  it('fails closed when one profile has multiple registrations for the same event', async () => {
    const profile = await createProfile('Perfil con inscripciones duplicadas');
    const first = await createLinkedRegistration(profile.id, 'duplicate-registration-a@example.test');
    const second = await createLinkedRegistration(profile.id, 'duplicate-registration-b@example.test');
    const credential = await issue(profile.id);

    const result = await scan(eventId, credential.body.data.qrPayload);

    expect(result.body.data.status).toBe('invalid');
    expect(result.body.data.message).toContain('inscripción única');
    const registrations = await testDb.pool.query(
      `SELECT id, checked_in FROM registrations_base WHERE id = ANY($1::uuid[]) ORDER BY id`,
      [[first.id, second.id]],
    );
    expect(registrations.rows).toHaveLength(2);
    expect(registrations.rows.every((registration) => registration.checked_in === false)).toBe(true);
  });

  it.each(['pending', 'failed', 'refunded', 'charged_back', 'cancelled'])(
    'does not admit a permanent QR when registration status is %s', async (paymentStatus) => {
      const profile = await createProfile(`Estado ${paymentStatus}`);
      await createLinkedRegistration(profile.id, `state-${paymentStatus}@example.test`, paymentStatus);
      const credential = await issue(profile.id);
      const result = await scan(eventId, credential.body.data.qrPayload);
      expect(result.body.data.status).toBe('unpaid');
      expect(result.body.data.registration.payment_status).toBe(paymentStatus);
      expect(result.body.data.registration.email).toBeUndefined();
    },
  );

  it('hides invalid, nonexistent, and revoked credentials behind the same response', async () => {
    const profile = await createProfile('Revocación');
    const issued = await issue(profile.id);
    const originalCode = issued.body.data.qrPayload;
    const credentialId = issued.body.data.credential.id;
    const revoke = await request(app)
      .post(`/api/organization/participant-credentials/${credentialId}/revoke`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Pérdida' });
    expect(revoke.status).toBe(200);
    const [revoked, unknown, manipulated] = await Promise.all([
      scan(eventId, originalCode),
      scan(eventId, `identifikte:idk:p1:${'f'.repeat(64)}`),
      scan(eventId, `${originalCode.slice(0, -1)}0`),
    ]);
    expect([revoked.body.data.status, unknown.body.data.status, manipulated.body.data.status]).toEqual(['invalid', 'invalid', 'invalid']);
    expect(new Set([revoked.body.data.message, unknown.body.data.message, manipulated.body.data.message]).size).toBe(1);
  });

  it('routes historical v1/v2 emailed QRs to kit pickup without changing identity or check-in', async () => {
    await testDb.pool.query(
      `UPDATE events_base SET settings = settings || $1::jsonb WHERE id = $2`,
      [JSON.stringify({ qr_secret: 'permanent-qr-legacy-test-secret' }), eventId],
    );
    const legacyV1 = await createRegistrationFixture({ fullName: 'Legacy V1', email: 'legacy-v1@example.test' });
    const legacyV2 = await createRegistrationFixture({ fullName: 'Legacy V2', email: 'legacy-v2@example.test' });
    const qrV1 = generateQrPayload(eventId, legacyV1.id, 'permanent-qr-legacy-test-secret');
    const qrV2 = generateQrPayload(eventId, legacyV2.id, 'permanent-qr-legacy-test-secret', 2);
    await testDb.pool.query(`UPDATE registrations_base SET qr_code = $1 WHERE id = $2`, [qrV1, legacyV1.id]);
    await testDb.pool.query(`UPDATE registrations_base SET qr_code = $1, qr_generation = 2 WHERE id = $2`, [qrV2, legacyV2.id]);
    const resultV1 = await scan(eventId, `identifikte:${qrV1}`);
    const resultV2 = await scan(eventId, `identifikte:${qrV2}`);
    expect(resultV1.body.data.status).toBe('kit_only');
    expect(resultV2.body.data.status).toBe('kit_only');
    const profileNull = await testDb.pool.query(`SELECT participant_profile_id FROM registrations_base WHERE id = $1`, [legacyV1.id]);
    expect(profileNull.rows[0].participant_profile_id).toBeNull();
  });

  it('does not interpret a cashless user UUID as a permanent participant credential', async () => {
    const result = await scan(eventId, fixtures.staffUser.id);
    expect(result.status).toBe(400);
    expect(result.body.error.code).toBe('INVALID_QR_FORMAT');
  });

  it('rejects using another organization credential and staff without access to the target event', async () => {
    const plan = await testDb.pool.query(`SELECT id FROM plans WHERE plan_code = 'standard' LIMIT 1`);
    const orgB = (await testDb.pool.query(
      `INSERT INTO organizations (name, active_plan_id) VALUES ('Credential Isolation B', $1) RETURNING id`,
      [plan.rows[0].id],
    )).rows[0].id;
    const adminB = await createUser({ email: `credential-admin-b-${Date.now()}@example.test`, password: PASSWORD, fullName: 'Admin B', role: 'admin', organizationId: orgB });
    const staffB = await createUser({ email: `credential-staff-b-${Date.now()}@example.test`, password: PASSWORD, fullName: 'Staff B', role: 'staff', organizationId: orgB });
    const eventB = await createEvent({ superadminId: fixtures.superadmin.id, adminId: adminB.id, organizationId: orgB, name: 'Event B', slug: `credential-event-b-${crypto.randomUUID()}`, price: 0 });
    await testDb.pool.query(
      `INSERT INTO staff (event_id, user_id, email, full_name, role, permissions, status, organization_id)
       VALUES ($1, $2, $3, $4, 'checker', '{}'::jsonb, 'active', $5)`,
      [eventB.id, staffB.id, staffB.email, staffB.full_name, orgB],
    );
    const loginB = await request(app).post('/api/auth/login').send({ email: staffB.email, password: PASSWORD });
    const profileA = await createProfile('Privacidad Org A');
    const credentialA = await issue(profileA.id);
    const crossTenant = await scan(eventB.id, credentialA.body.data.qrPayload, loginB.body.data.accessToken);
    expect(crossTenant.body.data.status).toBe('invalid');
    expect(JSON.stringify(crossTenant.body.data)).not.toContain('Privacidad Org A');
    expect(JSON.stringify(crossTenant.body.data)).not.toContain(organizationId);
    const denied = await scan(eventB.id, credentialA.body.data.qrPayload, staffToken);
    expect(denied.status).toBe(403);
  });
});

