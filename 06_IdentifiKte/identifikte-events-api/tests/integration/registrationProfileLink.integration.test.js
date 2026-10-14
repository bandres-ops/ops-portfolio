import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import app from '../../src/app.js';
import db from './testDatabase.js';
import helpers from './helpers.js';

const require = createRequire(import.meta.url);
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const StorageFactory = require('../../src/services/storage/StorageFactory.js');
const { prepareDatabase, resetDatabase, seedBaseFixtures, createEvent, createRegistration, createUser } = helpers;
const PASSWORD = 'Password123!';

describe('explicit administrative registration profile linking', () => {
  let fixtures;
  let organizationA;
  let organizationB;
  let eventA;
  let eventB;
  let adminAToken;
  let adminBToken;
  let staffToken;

  const login = async (email) => {
    const response = await request(app).post('/api/auth/login').send({ email, password: PASSWORD });
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    return response.body.data.accessToken;
  };
  const profile = async (organizationId, name, { attendeeId = null, email = null } = {}) => {
    const identity = await db.pool.query('INSERT INTO participant_identities(created_in_organization_id,attendee_id) VALUES($1,$2) RETURNING id', [organizationId, attendeeId]);
    const result = await db.pool.query(`INSERT INTO organization_participant_profiles(organization_id,participant_identity_id,full_name,email)
      VALUES($1,$2,$3,$4) RETURNING id,participant_identity_id`, [organizationId, identity.rows[0].id, name, email]);
    return { id: result.rows[0].id, identityId: result.rows[0].participant_identity_id };
  };
  const attendee = async (email) => {
    const result = await db.pool.query('INSERT INTO attendees(email,full_name,password_hash) VALUES($1,$2,$3) RETURNING id,email',
      [email, 'Portal Participant', await bcrypt.hash(PASSWORD, 4)]);
    const auth = await request(app).post('/api/attendee/auth/login').send({ email, password: PASSWORD });
    expect(auth.status, JSON.stringify(auth.body)).toBe(200);
    return { ...result.rows[0], token: auth.body.data.accessToken };
  };
  const registration = (eventId, options = {}) => createRegistration({
    eventId, organizationId: options.organizationId || organizationA, fullName: options.name || 'Historical Registration',
    email: options.email || 'historic@example.test', paymentStatus: options.paymentStatus || 'paid',
  });
  const link = (token, eventId, regId, participantProfileId) => request(app)
    .patch(`/api/events/${eventId}/registrations/${regId}/profile-link`)
    .set('Authorization', `Bearer ${token}`).send({ participantProfileId });
  const attendeeEvents = (token) => request(app).get('/api/attendee/events').set('Authorization', `Bearer ${token}`);

  beforeEach(async () => {
    helpers.assertTestDatabaseTarget();
    prepareDatabase();
    await resetDatabase();
    fixtures = await seedBaseFixtures();
    organizationA = fixtures.admin.organization_id;
    eventA = fixtures.paidEvent;
    const orgB = await db.pool.query(`INSERT INTO organizations(name,active_plan_id)
      SELECT 'Registration Link Tenant B',id FROM plans WHERE plan_code='standard' RETURNING id`);
    organizationB = orgB.rows[0].id;
    const adminB = await createUser({ email: 'admin-b@example.test', password: PASSWORD, fullName: 'Admin B', role: 'admin', organizationId: organizationB });
    eventB = await createEvent({ superadminId: fixtures.superadmin.id, adminId: adminB.id, organizationId: organizationB,
      name: 'Tenant B event', slug: `tenant-b-${Date.now()}`, price: 0 });
    adminAToken = await login(fixtures.admin.email);
    adminBToken = await login(adminB.email);
    staffToken = await login(fixtures.staffUser.email);
  });

  afterAll(async () => {
    await resetDatabase();
    await db.pool.end();
    StorageFactory.reset();
  });

  it('links NULL to a same-organization profile once and atomically audits only ownership data', async () => {
    const candidate = await profile(organizationA, 'Chosen Participant', { email: 'candidate@example.test' });
    const row = await registration(eventA.id, { email: 'legacy-registration@example.test' });
    const before = await db.pool.query('SELECT qr_code,qr_generation,payment_status,checked_in,additional_data FROM registrations_base WHERE id=$1', [row.id]);

    const response = await link(adminAToken, eventA.id, row.id, candidate.id).expect(200);
    expect(response.body.data).toMatchObject({ registrationId: row.id, participantProfileId: candidate.id, participantName: 'Chosen Participant' });
    const after = await db.pool.query('SELECT participant_profile_id,qr_code,qr_generation,payment_status,checked_in,additional_data FROM registrations_base WHERE id=$1', [row.id]);
    expect(after.rows[0]).toEqual({ participant_profile_id: candidate.id, ...before.rows[0] });
    const audit = await db.pool.query(`SELECT organization_id,event_id,entity_id,user_id,action,entity,details
      FROM audit_logs WHERE action='registration_profile_linked' AND entity_id=$1`, [row.id]);
    expect(audit.rows).toHaveLength(1);
    expect(audit.rows[0]).toMatchObject({ organization_id: organizationA, event_id: eventA.id, entity_id: row.id,
      user_id: fixtures.admin.id, action: 'registration_profile_linked', entity: 'registration', details: { participant_profile_id: candidate.id } });
    expect(JSON.stringify(audit.rows)).not.toMatch(/email|phone|payment|qr_code/i);
  });

  it('rejects cross-organization and malformed profile IDs without mutation', async () => {
    const foreign = await profile(organizationB, 'Tenant B Participant');
    const row = await registration(eventA.id);
    await link(adminAToken, eventA.id, row.id, foreign.id).expect(404);
    await link(adminAToken, eventA.id, row.id, 'not-a-uuid').expect(400);
    const stored = await db.pool.query('SELECT participant_profile_id FROM registrations_base WHERE id=$1', [row.id]);
    expect(stored.rows[0].participant_profile_id).toBeNull();
    await link(adminBToken, eventA.id, row.id, foreign.id).expect(403);
  });

  it('does not overwrite a linked profile and allows only one concurrent NULL-to-profile winner', async () => {
    const first = await profile(organizationA, 'First Chosen');
    const second = await profile(organizationA, 'Second Chosen');
    const alreadyLinked = await registration(eventA.id);
    await db.pool.query('UPDATE registrations_base SET participant_profile_id=$1 WHERE id=$2', [first.id, alreadyLinked.id]);
    await link(adminAToken, eventA.id, alreadyLinked.id, second.id).expect(409);
    expect((await db.pool.query('SELECT participant_profile_id FROM registrations_base WHERE id=$1', [alreadyLinked.id])).rows[0].participant_profile_id).toBe(first.id);

    const pending = await registration(eventA.id, { email: 'race@example.test' });
    const results = await Promise.all([
      link(adminAToken, eventA.id, pending.id, first.id),
      link(adminAToken, eventA.id, pending.id, second.id),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    const linked = await db.pool.query('SELECT participant_profile_id FROM registrations_base WHERE id=$1', [pending.id]);
    expect([first.id, second.id]).toContain(linked.rows[0].participant_profile_id);
    expect((await db.pool.query(`SELECT count(*)::int AS total FROM audit_logs WHERE action='registration_profile_linked' AND entity_id=$1`, [pending.id])).rows[0].total).toBe(1);
  });

  it('requires owner/admin and rejects attendee requests', async () => {
    const candidate = await profile(organizationA, 'Restricted Candidate');
    const row = await registration(eventA.id);
    await link(staffToken, eventA.id, row.id, candidate.id).expect(403);
    const participant = await attendee('portal-requester@example.test');
    await link(participant.token, eventA.id, row.id, candidate.id).expect((response) => expect([401, 403]).toContain(response.status));
    await request(app).patch(`/api/events/${eventA.id}/registrations/${row.id}/profile-link`).send({ participantProfileId: candidate.id }).expect(401);
    expect((await db.pool.query('SELECT participant_profile_id FROM registrations_base WHERE id=$1', [row.id])).rows[0].participant_profile_id).toBeNull();
  });

  it('makes historical NULL and transferred registrations visible only after explicit linking to the owned profile', async () => {
    const owner = await attendee('owned-participant@example.test');
    const other = await attendee('other-participant@example.test');
    const ownerProfile = await profile(organizationA, 'Owned Participant', { attendeeId: owner.id, email: owner.email });
    await profile(organizationA, 'Other Participant', { attendeeId: other.id, email: owner.email });

    const historical = await registration(eventA.id, { email: owner.email });
    expect((await attendeeEvents(owner.token).expect(200)).body.data.events.map((event) => event.registrationId)).not.toContain(historical.id);
    await link(adminAToken, eventA.id, historical.id, ownerProfile.id).expect(200);
    expect((await attendeeEvents(owner.token).expect(200)).body.data.events.map((event) => event.registrationId)).toContain(historical.id);
    expect((await attendeeEvents(other.token).expect(200)).body.data.events.map((event) => event.registrationId)).not.toContain(historical.id);

    const sender = await attendee('transfer-sender@example.test');
    const recipient = await attendee('transfer-recipient@example.test');
    const senderProfile = await profile(organizationA, 'Transfer Sender', { attendeeId: sender.id, email: sender.email });
    const recipientProfile = await profile(organizationA, 'Transfer Recipient', { attendeeId: recipient.id, email: recipient.email });
    const transferred = await registration(eventA.id, { email: sender.email });
    const secret = 'test-transfer-qr-secret';
    await db.pool.query(`UPDATE events_base SET settings=COALESCE(settings,'{}'::jsonb)||jsonb_build_object('qr_secret',$1::text) WHERE id=$2`, [secret, eventA.id]);
    await db.pool.query(`UPDATE registrations_base SET participant_profile_id=$1,original_purchaser_email=$2,
      qr_code=$3,qr_generation=1 WHERE id=$4`, [senderProfile.id, sender.email, `idk:v1:${eventA.id}:${transferred.id}:${'a'.repeat(22)}`, transferred.id]);
    const transferToken = jwt.sign({ transfer_type: 'ticket_transfer', ticket_id: transferred.id,
      from_email: sender.email, to_email: recipient.email }, process.env.JWT_SECRET, { expiresIn: '48h' });
    await db.pool.query(`INSERT INTO ticket_transfers(ticket_id,organization_id,event_id,from_email,to_email,token,status,expires_at)
      VALUES($1,$2,$3,$4,$5,$6,'pending',NOW()+INTERVAL '48 hours')`, [transferred.id, organizationA, eventA.id, sender.email, recipient.email, transferToken]);
    StorageFactory.setInstance({ getPublicUrl: (key) => `https://storage.invalid/${key}`, uploadBuffer: async () => 'stored', delete: async () => {} });
    const accepted = await request(app).post('/api/public/transfers/accept').send({ token: transferToken });
    expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
    const afterTransfer = await db.pool.query('SELECT participant_profile_id,qr_code,qr_generation,payment_status,checked_in FROM registrations_base WHERE id=$1', [transferred.id]);
    expect(afterTransfer.rows[0].participant_profile_id).toBeNull();
    expect(afterTransfer.rows[0].qr_generation).toBe(2);
    expect(afterTransfer.rows[0].qr_code).not.toBe(`idk:v1:${eventA.id}:${transferred.id}:${'a'.repeat(22)}`);
    expect((await attendeeEvents(sender.token).expect(200)).body.data.events.map((event) => event.registrationId)).not.toContain(transferred.id);
    expect((await attendeeEvents(recipient.token).expect(200)).body.data.events.map((event) => event.registrationId)).not.toContain(transferred.id);
    expect((await attendeeEvents(other.token).expect(200)).body.data.events.map((event) => event.registrationId)).not.toContain(transferred.id);

    await link(adminAToken, eventA.id, transferred.id, recipientProfile.id).expect(200);
    expect((await attendeeEvents(recipient.token).expect(200)).body.data.events.map((event) => event.registrationId)).toContain(transferred.id);
    expect((await attendeeEvents(sender.token).expect(200)).body.data.events.map((event) => event.registrationId)).not.toContain(transferred.id);
    expect((await attendeeEvents(other.token).expect(200)).body.data.events.map((event) => event.registrationId)).not.toContain(transferred.id);
  });

  it('fails closed for an invalid transfer token without changing ownership or granting recipient access', async () => {
    const sender = await attendee('invalid-transfer-sender@example.test');
    const recipient = await attendee('invalid-transfer-recipient@example.test');
    const senderProfile = await profile(organizationA, 'Invalid Transfer Sender', { attendeeId: sender.id, email: sender.email });
    const row = await registration(eventA.id, { email: sender.email });
    const validToken = jwt.sign({
      transfer_type: 'ticket_transfer',
      ticket_id: row.id,
      from_email: sender.email,
      to_email: recipient.email,
    }, process.env.JWT_SECRET, { expiresIn: '48h' });
    await db.pool.query('UPDATE registrations_base SET participant_profile_id=$1 WHERE id=$2', [senderProfile.id, row.id]);
    await db.pool.query(`INSERT INTO ticket_transfers(ticket_id,organization_id,event_id,from_email,to_email,token,status,expires_at)
      VALUES($1,$2,$3,$4,$5,$6,'pending',NOW()+INTERVAL '48 hours')`,
    [row.id, organizationA, eventA.id, sender.email, recipient.email, validToken]);

    const before = await db.pool.query(`SELECT email,participant_profile_id,qr_code,qr_generation,payment_status,checked_in
      FROM registrations_base WHERE id=$1`, [row.id]);
    const signature = validToken.split('.');
    signature[2] = `${signature[2][0] === 'A' ? 'B' : 'A'}${signature[2].slice(1)}`;
    const response = await request(app).post('/api/public/transfers/accept').send({ token: signature.join('.') });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_TOKEN');
    const after = await db.pool.query(`SELECT email,participant_profile_id,qr_code,qr_generation,payment_status,checked_in
      FROM registrations_base WHERE id=$1`, [row.id]);
    expect(after.rows[0]).toEqual(before.rows[0]);
    expect((await db.pool.query('SELECT status FROM ticket_transfers WHERE token=$1', [validToken])).rows[0].status).toBe('pending');
    expect((await attendeeEvents(recipient.token).expect(200)).body.data.events.map((event) => event.registrationId)).not.toContain(row.id);
    await request(app).get(`/api/attendee/events/${row.id}`).set('Authorization', `Bearer ${recipient.token}`).expect(404);
  });
});
