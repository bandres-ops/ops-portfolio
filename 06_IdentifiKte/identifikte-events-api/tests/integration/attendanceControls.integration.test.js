import request from 'supertest';
import crypto from 'node:crypto';
import { beforeAll, beforeEach, afterAll, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import app from '../../src/app.js';
import db from '../../src/config/database.js';
import helpers from './helpers.js';
import testDb from './testDatabase.js';

const require = createRequire(import.meta.url);
const { generateQrPayload } = require('../../src/services/qrCrypto.js');
const { prepareDatabase, resetDatabase, seedBaseFixtures, createRegistration } = helpers;
const password = 'Password123!';

describe('event attendance controls', () => {
  let fixtures;
  let adminToken;
  let staffToken;
  let eventId;
  let organizationId;
  let nextPosition = 1;
  let qrSecret = 'attendance-test-secret';

  const endpoint = (controlId, suffix = '') => `/api/events/${eventId}/attendance-controls/${controlId}${suffix}`;
  const auth = (token = adminToken) => ({ Authorization: `Bearer ${token}` });
  const create = (name = 'Salida de prueba', position = nextPosition++) => request(app)
    .post(`/api/events/${eventId}/attendance-controls`).set(auth()).send({ name, position });
  const makeRegistration = async (name, status = 'paid') => {
    const registration = await createRegistration({ eventId, fullName: name, email: `${name.toLowerCase().replaceAll(' ', '.')}@example.test`, paymentStatus: status });
    const qr = generateQrPayload(eventId, registration.id, qrSecret, 1);
    await testDb.pool.query(`UPDATE registrations_base SET qr_code=$1 WHERE id=$2`, [qr, registration.id]);
    const identity = await testDb.pool.query('INSERT INTO participant_identities(created_in_organization_id) VALUES($1) RETURNING id', [organizationId]);
    const profile = await testDb.pool.query('INSERT INTO organization_participant_profiles(organization_id,participant_identity_id,full_name) VALUES($1,$2,$3) RETURNING id', [organizationId, identity.rows[0].id, name]);
    await testDb.pool.query('UPDATE registrations_base SET participant_profile_id=$1 WHERE id=$2', [profile.rows[0].id, registration.id]);
    const token = crypto.randomBytes(32).toString('hex');
    await testDb.pool.query('INSERT INTO participant_credentials(organization_id,participant_profile_id,token_hash,issued_by) VALUES($1,$2,$3,$4)', [organizationId, profile.rows[0].id, crypto.createHash('sha256').update(token).digest('hex'), fixtures.admin.id]);
    return { ...registration, qr_code: 'idk:p1:' + token };
  };
  const scan = (controlId, code, token = staffToken) => request(app)
    .post(endpoint(controlId, '/scan')).set(auth(token)).send({ code });
  const open = (controlId) => request(app).post(endpoint(controlId, '/open')).set(auth()).send({});
  const summary = async (controlId) => (await request(app).get(endpoint(controlId, '/summary')).set(auth())).body.data.summary;

  beforeAll(async () => {
    prepareDatabase();
  });

  beforeEach(async () => {
    await resetDatabase();
    fixtures = await seedBaseFixtures();
    eventId = fixtures.paidEvent.id;
    organizationId = fixtures.admin.organization_id;
    nextPosition = 1;
    await testDb.pool.query(`UPDATE events_base SET settings=jsonb_set(settings,'{qr_secret}',$1::jsonb,true) WHERE id=$2`, [JSON.stringify(qrSecret), eventId]);
    const [adminLogin, staffLogin] = await Promise.all([
      request(app).post('/api/auth/login').send({ email: fixtures.admin.email, password }),
      request(app).post('/api/auth/login').send({ email: fixtures.staffUser.email, password }),
    ]);
    adminToken = adminLogin.body.data.accessToken;
    staffToken = staffLogin.body.data.accessToken;
  });

  afterAll(async () => {
    await resetDatabase();
    await db.pool.end();
  });

  it('creates and edits a DRAFT, then opens a frozen paid-only roster', async () => {
    const paid = await makeRegistration('Expected Person');
    await makeRegistration('Pending Person', 'pending');
    const response = await create();
    expect(response.status).toBe(201);
    const control = response.body.data.control;
    const edited = await request(app).patch(endpoint(control.id)).set(auth()).send({ name: 'Salida Liniers', position: 2 });
    expect(edited.status).toBe(200);
    expect((await open(control.id)).status).toBe(200);
    expect(await summary(control.id)).toMatchObject({ expected: 1, present: 0, pending: 1, percentage: 0 });
    expect((await scan(control.id, paid.qr_code)).body.data.status).toBe('valid');
    expect((await scan(control.id, paid.qr_code)).body.data.status).toBe('already_present');
    expect(await summary(control.id)).toMatchObject({ expected: 1, present: 1, pending: 0, percentage: 100 });
  });

  it('keeps independent controls and does not mutate general check-in in either direction', async () => {
    const registration = await makeRegistration('Independent Person');
    const first = (await create('Control A', 1)).body.data.control;
    const second = (await create('Control B', 2)).body.data.control;
    await open(first.id); await open(second.id);
    expect((await scan(first.id, registration.qr_code)).body.data.status).toBe('valid');
    const stored = await testDb.pool.query(`SELECT checked_in FROM registrations_base WHERE id=$1`, [registration.id]);
    expect(stored.rows[0].checked_in).toBe(false);
    expect(await summary(second.id)).toMatchObject({ expected: 1, present: 0, pending: 1 });
    await testDb.pool.query(`UPDATE registrations_base SET checked_in=TRUE WHERE id=$1`, [registration.id]);
    expect(await summary(second.id)).toMatchObject({ expected: 1, present: 0, pending: 1 });
  });

  it('routes emailed v2 to kit pickup and rejects unpaid, unknown cashless, and out-of-roster cards', async () => {
    const v2registration = await makeRegistration('Version Two');
    const v2 = generateQrPayload(eventId, v2registration.id, qrSecret, 2);
    await testDb.pool.query(`UPDATE registrations_base SET qr_code=$1 WHERE id=$2`, [v2, v2registration.id]);
    const pending = await makeRegistration('Unpaid', 'pending');
    const control = (await create('QR checks', 1)).body.data.control;
    await open(control.id);
    expect((await scan(control.id, v2)).body.data.status).toBe('kit_only');
    expect((await scan(control.id, pending.qr_code)).body.data.status).toBe('unpaid');
    expect((await scan(control.id, '00000000-0000-0000-0000-000000000001')).body.data.status).toBe('invalid');
    const late = await makeRegistration('Late Participant');
    expect((await scan(control.id, late.qr_code)).body.data.status).toBe('not_in_roster');
    const candidates = await request(app).get(endpoint(control.id, '/roster-candidates')).query({ search: 'Late' }).set(auth());
    expect(candidates.body.data.items.map((item) => item.id)).toContain(late.id);
    const added = await request(app).post(endpoint(control.id, '/roster')).set(auth()).send({ registrationId: late.id, reason: 'Aprobación tardía' });
    expect(added.status).toBe(200);
    expect((await request(app).get(endpoint(control.id, '/roster-candidates')).query({ search: 'Late' }).set(auth())).body.data.items).toHaveLength(0);
    expect((await summary(control.id)).expected).toBe(2);
    expect((await request(app).post(endpoint(control.id, '/roster')).set(auth()).send({ registrationId: late.id, reason: 'Duplicado' })).body.data.added).toBe(false);
    const roster = await request(app).get(endpoint(control.id, '/roster')).query({ status: 'PENDING', search: 'Late', limit: 1, offset: 0 }).set(auth());
    expect(roster.body.data.items).toHaveLength(1);
    expect(roster.body.data.items[0]).not.toHaveProperty('email');
    expect(roster.body.data.items[0]).not.toHaveProperty('phone');
  });

  it('rejects scans when a roster registration has since become ineligible', async () => {
    const statuses = ['pending', 'failed', 'refunded', 'charged_back', 'cancelled'];
    const registrations = await Promise.all(statuses.map((_, index) => makeRegistration(`Status ${index}`)));
    const control = (await create('Eligibility', 1)).body.data.control;
    await open(control.id);
    for (let index = 0; index < statuses.length; index += 1) {
      await testDb.pool.query(`UPDATE registrations_base SET payment_status=$1 WHERE id=$2`, [statuses[index], registrations[index].id]);
      expect((await scan(control.id, registrations[index].qr_code)).body.data.status).toBe('unpaid');
    }
    expect((await summary(control.id)).expected).toBe(statuses.length);
  });

  it('serializes concurrent OPEN requests and creates only one frozen roster', async () => {
    await makeRegistration('Concurrent Open Participant');
    const control = (await create('Concurrent open', 1)).body.data.control;
    const responses = await Promise.all([open(control.id), open(control.id)]);
    expect(responses.filter((response) => response.status === 200)).toHaveLength(1);
    expect(responses.filter((response) => response.status === 409)).toHaveLength(1);
    expect(await summary(control.id)).toMatchObject({ expected: 1, present: 0, pending: 1 });
  });

  it('resolves p1 for a linked registration, then deduplicates concurrent scans', async () => {
    const registration = await makeRegistration('Permanent Person');
    const identity = await testDb.pool.query(`INSERT INTO participant_identities (created_in_organization_id) VALUES ($1) RETURNING id`, [organizationId]);
    const profile = await testDb.pool.query(`INSERT INTO organization_participant_profiles (organization_id,participant_identity_id,full_name) VALUES ($1,$2,$3) RETURNING id`, [organizationId, identity.rows[0].id, 'Permanent Person']);
    await testDb.pool.query(`UPDATE registrations_base SET participant_profile_id=$1 WHERE id=$2`, [profile.rows[0].id, registration.id]);
    const credential = await request(app).post(`/api/organization/participant-profiles/${profile.rows[0].id}/credentials`).set(auth()).send({});
    expect(credential.status).toBe(201);
    const p1 = credential.body.data.qrPayload;
    const control = (await create('P1 control', 1)).body.data.control;
    await open(control.id);
    const outcomes = await Promise.all(Array.from({ length: 10 }, () => scan(control.id, p1)));
    expect(outcomes).toHaveLength(10);
    for (const [index, outcome] of outcomes.entries()) {
      expect(outcome.status, `P1 scan ${index + 1}: ${outcome.text}`).toBe(200);
      expect(outcome.body, `P1 scan ${index + 1} response`).toMatchObject({
        success: true,
        data: { status: expect.any(String) },
      });
    }
    expect(outcomes.filter((item) => item.body.data.status === 'valid')).toHaveLength(1);
    expect(outcomes.filter((item) => item.body.data.status === 'already_present')).toHaveLength(9);
    expect(await summary(control.id)).toMatchObject({ expected: 1, present: 1, pending: 0 });
    const persisted = await testDb.pool.query(
      `SELECT organization_id,event_id,control_id,registration_id,is_active,source FROM attendance_control_presence WHERE control_id=$1`,
      [control.id],
    );
    expect(persisted.rows).toEqual([expect.objectContaining({
      organization_id: organizationId,
      event_id: eventId,
      control_id: control.id,
      registration_id: registration.id,
      is_active: true,
      source: 'QR_P1',
    })]);
    const history = await testDb.pool.query(
      `SELECT organization_id,event_id,control_id,registration_id,action,source FROM attendance_control_history WHERE control_id=$1 AND action='PRESENCE_RECORDED'`,
      [control.id],
    );
    expect(history.rows).toHaveLength(1);
    expect(history.rows[0]).toMatchObject({
      organization_id: organizationId,
      event_id: eventId,
      control_id: control.id,
      registration_id: registration.id,
      source: 'QR_P1',
    });
    expect((await scan(control.id, p1)).body.data.status).toBe('already_present');
  });

  it('fails closed when one p1 profile has multiple registrations in the same event', async () => {
    const identity = await testDb.pool.query(`INSERT INTO participant_identities (created_in_organization_id) VALUES ($1) RETURNING id`, [organizationId]);
    const profile = await testDb.pool.query(`INSERT INTO organization_participant_profiles (organization_id,participant_identity_id,full_name) VALUES ($1,$2,'Ambiguous Person') RETURNING id`, [organizationId, identity.rows[0].id]);
    const first = await makeRegistration('Ambiguous First');
    const second = await makeRegistration('Ambiguous Second');
    await testDb.pool.query(`UPDATE registrations_base SET participant_profile_id=$1 WHERE id=ANY($2::uuid[])`, [profile.rows[0].id, [first.id, second.id]]);
    const issued = await request(app).post(`/api/organization/participant-profiles/${profile.rows[0].id}/credentials`).set(auth()).send({});
    const control = (await create('Ambiguous', 1)).body.data.control;
    await open(control.id);
    expect((await scan(control.id, issued.body.data.qrPayload)).body.data.status).toBe('ambiguous_registration');
    expect(await summary(control.id)).toMatchObject({ expected: 2, present: 0, pending: 2 });
  });

  it('rejects a valid p1 profile with no registration for the current event', async () => {
    const identity = await testDb.pool.query(`INSERT INTO participant_identities (created_in_organization_id) VALUES ($1) RETURNING id`, [organizationId]);
    const profile = await testDb.pool.query(`INSERT INTO organization_participant_profiles (organization_id,participant_identity_id,full_name) VALUES ($1,$2,'No Registration') RETURNING id`, [organizationId, identity.rows[0].id]);
    const issued = await request(app).post(`/api/organization/participant-profiles/${profile.rows[0].id}/credentials`).set(auth()).send({});
    const control = (await create('No registration', 1)).body.data.control;
    await open(control.id);
    expect((await scan(control.id, issued.body.data.qrPayload)).body.data.status).toBe('no_registration');
    expect(await summary(control.id)).toMatchObject({ expected: 0, present: 0, pending: 0 });
  });

  it('rejects revoked p1 and prevents credentials from another tenant being used', async () => {
    const organizationB = await testDb.pool.query(`INSERT INTO organizations (name,active_plan_id) SELECT 'P1 Tenant B',id FROM plans WHERE plan_code='standard' RETURNING id`);
    const adminB = await helpers.createUser({ email: 'p1-admin-b@example.test', password, fullName: 'P1 Tenant B Admin', role: 'admin', organizationId: organizationB.rows[0].id });
    const eventB = await helpers.createEvent({ superadminId: fixtures.superadmin.id, adminId: adminB.id, organizationId: organizationB.rows[0].id, name: 'P1 Tenant B Event', slug: 'p1-tenant-b-event', price: 0 });
    const staffB = await helpers.createUser({ email: 'p1-staff-b@example.test', password, fullName: 'P1 Tenant B Staff', role: 'staff', organizationId: organizationB.rows[0].id });
    await testDb.pool.query(`INSERT INTO staff (event_id,user_id,email,full_name,role,permissions,status,organization_id) VALUES ($1,$2,$3,$4,'checker','{}','active',$5)`, [eventB.id, staffB.id, staffB.email, staffB.full_name, organizationB.rows[0].id]);
    const identity = await testDb.pool.query(`INSERT INTO participant_identities (created_in_organization_id) VALUES ($1) RETURNING id`, [organizationB.rows[0].id]);
    const profile = await testDb.pool.query(`INSERT INTO organization_participant_profiles (organization_id,participant_identity_id,full_name) VALUES ($1,$2,'Tenant B Participant') RETURNING id`, [organizationB.rows[0].id, identity.rows[0].id]);
    const registration = await createRegistration({ eventId: eventB.id, organizationId: organizationB.rows[0].id, fullName: 'Tenant B Participant', email: 'p1-person-b@example.test', paymentStatus: 'paid' });
    await testDb.pool.query(`UPDATE registrations_base SET participant_profile_id=$1 WHERE id=$2`, [profile.rows[0].id, registration.id]);
    const loginB = await request(app).post('/api/auth/login').send({ email: adminB.email, password });
    const staffLoginB = await request(app).post('/api/auth/login').send({ email: staffB.email, password });
    const issued = await request(app).post(`/api/organization/participant-profiles/${profile.rows[0].id}/credentials`).set(auth(loginB.body.data.accessToken)).send({});
    const p1 = issued.body.data.qrPayload;
    const controlB = (await request(app).post(`/api/events/${eventB.id}/attendance-controls`).set(auth(loginB.body.data.accessToken)).send({ name: 'Tenant B control', position: 1 })).body.data.control;
    await request(app).post(`/api/events/${eventB.id}/attendance-controls/${controlB.id}/open`).set(auth(loginB.body.data.accessToken)).send({});
    const scanB = (code) => request(app).post(`/api/events/${eventB.id}/attendance-controls/${controlB.id}/scan`).set(auth(staffLoginB.body.data.accessToken)).send({ code });
    expect((await scanB(p1)).body.data.status).toBe('valid');
    const controlA = (await create('Tenant A control', 1)).body.data.control;
    await open(controlA.id);
    expect((await scan(controlA.id, p1)).body.data.status).toBe('invalid');
    const credentialId = issued.body.data.credential.id;
    const revoked = await request(app).post(`/api/organization/participant-credentials/${credentialId}/revoke`).set(auth(loginB.body.data.accessToken)).send({ reason: 'Tarjeta perdida' });
    expect(revoked.status).toBe(200);
    expect((await scanB(p1)).body.data.status).toBe('invalid');
  });

  it('supports explicit exclusion and reversible manual correction with append-only history', async () => {
    const registration = await makeRegistration('Correction Person');
    const control = (await create('Corrections', 1)).body.data.control;
    await open(control.id);
    const marked = await request(app).patch(endpoint(control.id, `/roster/${registration.id}/presence`)).set(auth()).send({ present: true });
    expect(marked.body.data.status).toBe('present');
    const excludePresent = await request(app).post(endpoint(control.id, `/roster/${registration.id}/exclude`)).set(auth()).send({ reason: 'No excluir mientras está presente' });
    expect(excludePresent.status).toBe(409);
    const revoked = await request(app).patch(endpoint(control.id, `/roster/${registration.id}/presence`)).set(auth()).send({ present: false, reason: 'Marcado por error' });
    expect(revoked.body.data.status).toBe('pending');
    expect((await request(app).patch(endpoint(control.id, `/roster/${registration.id}/presence`)).set(auth()).send({ present: true, reason: 'Confirmado en lista' })).body.data.status).toBe('present');
    expect((await request(app).patch(endpoint(control.id, `/roster/${registration.id}/presence`)).set(auth()).send({ present: false, reason: 'Ausencia confirmada' })).body.data.status).toBe('pending');
    expect((await request(app).post(endpoint(control.id, `/roster/${registration.id}/exclude`)).set(auth()).send({ reason: 'No participará' })).status).toBe(200);
    expect(await summary(control.id)).toMatchObject({ expected: 0, present: 0, pending: 0 });
    const history = await testDb.pool.query(`SELECT action,previous_state,new_state,reason FROM attendance_control_history WHERE control_id=$1 ORDER BY occurred_at`, [control.id]);
    expect(history.rows.map((item) => item.action)).toContain('PRESENCE_REVOKED');
    expect(history.rows.map((item) => item.action)).toContain('ROSTER_EXCLUDED');
    const retained = await testDb.pool.query(`SELECT rr.is_active AS roster_active,p.is_active AS presence_active FROM attendance_control_roster rr JOIN attendance_control_presence p USING (organization_id,event_id,control_id,registration_id) WHERE rr.control_id=$1 AND rr.registration_id=$2`, [control.id, registration.id]);
    expect(retained.rows).toEqual([{ roster_active: false, presence_active: false }]);
  });

  it('searches, filters, and paginates the roster without exposing contact fields', async () => {
    const registrations = await Promise.all([
      makeRegistration('Pagination Alpha'),
      makeRegistration('Pagination Beta'),
      makeRegistration('Pagination Gamma'),
    ]);
    const control = (await create('Roster pagination', 1)).body.data.control;
    await open(control.id);
    await scan(control.id, registrations[0].qr_code);
    const present = await request(app).get(endpoint(control.id, '/roster')).query({ status: 'PRESENT', limit: 10, offset: 0 }).set(auth());
    expect(present.body.data.items.map((item) => item.id)).toEqual([registrations[0].id]);
    const pageOne = await request(app).get(endpoint(control.id, '/roster')).query({ status: 'PENDING', limit: 1, offset: 0 }).set(auth());
    const pageTwo = await request(app).get(endpoint(control.id, '/roster')).query({ status: 'PENDING', limit: 1, offset: 1 }).set(auth());
    expect(pageOne.body.data.items).toHaveLength(1);
    expect(pageTwo.body.data.items).toHaveLength(1);
    expect(pageOne.body.data.items[0].id).not.toBe(pageTwo.body.data.items[0].id);
    const search = await request(app).get(endpoint(control.id, '/roster')).query({ search: 'Gamma', limit: 10, offset: 0 }).set(auth());
    expect(search.body.data.items.map((item) => item.id)).toEqual([registrations[2].id]);
    expect(search.body.data.items[0]).not.toHaveProperty('email');
    expect(search.body.data.items[0]).not.toHaveProperty('phone');
  });

  it('records an auditable attendance follow-up once and lets coordinators resolve it', async () => {
    const registration = await makeRegistration('Follow-up Participant');
    const control = (await create('Ingreso principal', 1)).body.data.control;
    await open(control.id);
    const incidentUrl = `/api/events/${eventId}/attendance-controls/${control.id}/incidents`;
    const first = await request(app).post(incidentUrl).set(auth(staffToken)).send({
      registrationId: registration.id, reason: 'No se presentó en este punto', notes: 'Avisar a coordinación',
    });
    expect(first.status).toBe(201);
    expect(first.body.data.issue.status).toBe('PENDING_REVIEW');
    const duplicate = await request(app).post(incidentUrl).set(auth(staffToken)).send({
      registrationId: registration.id, reason: 'No se presentó en este punto',
    });
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.data.issue.id).toBe(first.body.data.issue.id);

    const managerList = await request(app).get(`/api/events/${eventId}/attendance-incidents`).set(auth());
    expect(managerList.status).toBe(200);
    expect(managerList.body.data.items).toHaveLength(1);
    expect(managerList.body.data.items[0]).toMatchObject({ full_name: 'Follow-up Participant', reported_by: fixtures.staffUser.id });
    expect(managerList.body.data.items[0]).not.toHaveProperty('email');

    const incidentId = first.body.data.issue.id;
    const updated = await request(app).patch(`/api/events/${eventId}/attendance-incidents/${incidentId}`).set(auth()).send({ status: 'IN_CONTACT', note: 'Coordinación está revisando' });
    expect(updated.status, JSON.stringify(updated.body)).toBe(200);
    const resolved = await request(app).patch(`/api/events/${eventId}/attendance-incidents/${incidentId}`).set(auth()).send({ status: 'RESOLVED', note: 'Caso verificado y cerrado' });
    expect(resolved.status).toBe(200);
    const history = await testDb.pool.query(`SELECT action,previous_status,new_status,actor_id FROM attendance_control_incident_history WHERE incident_id=$1 ORDER BY occurred_at,id`, [incidentId]);
    expect(history.rows.map((row) => row.action)).toEqual(['CREATED', 'STATUS_UPDATED', 'STATUS_UPDATED']);
    expect(history.rows.at(-1)).toMatchObject({ previous_status: 'IN_CONTACT', new_status: 'RESOLVED', actor_id: fixtures.admin.id });
    const timeline = await request(app).get(endpoint(control.id, `/roster/${registration.id}/attendance-history`)).set(auth());
    expect(timeline.status).toBe(200);
    expect(timeline.body.data.controls).toHaveLength(1);
    expect(timeline.body.data.participant.full_name).toBe('Follow-up Participant');
  });

  it('emits only a minimal update to the authorized attendance room after a scan', async () => {
    const registration = await makeRegistration('Socket Participant');
    const control = (await create('Socket event', 1)).body.data.control;
    await open(control.id);
    const events = [];
    app.set('io', { to: (room) => ({ emit: (event, payload) => events.push({ room, event, payload }) }) });
    try {
      expect((await scan(control.id, registration.qr_code)).body.data.status).toBe('valid');
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({
        room: `event:${eventId}:attendance`,
        event: 'attendance.updated',
        payload: { eventId, controlId: control.id, registrationId: registration.id, status: 'PRESENT' },
      });
      expect(Object.keys(events[0].payload).sort()).toEqual(['controlId', 'eventId', 'registrationId', 'status']);
      expect(JSON.stringify(events[0])).not.toContain('Socket Participant');
    } finally {
      app.set('io', { to: () => ({ emit: () => {} }) });
    }
  });

  it('closes permanently, rejects normal scans, and allows reasoned admin correction', async () => {
    const registration = await makeRegistration('Closed Control Person');
    const control = (await create('Closed', 1)).body.data.control;
    await open(control.id);
    expect((await request(app).post(endpoint(control.id, '/close')).set(auth()).send({})).status).toBe(200);
    expect((await scan(control.id, registration.qr_code)).body.data.status).toBe('control_closed');
    const correction = await request(app).patch(endpoint(control.id, `/roster/${registration.id}/presence`)).set(auth()).send({ present: true, reason: 'Acta verificada' });
    expect(correction.status).toBe(200);
  });

  it('fails closed on a DRAFT, denies unauthorized event staff, and keeps summary counts consistent', async () => {
    const control = (await create('Not open', 1)).body.data.control;
    expect((await scan(control.id, 'idk:p1:' + '0'.repeat(64))).body.data.status).toBe('control_not_open');
    const unauthorized = await request(app).post(endpoint(control.id, '/scan')).set(auth(adminToken)).send({ code: 'idk:v1:any' });
    expect(unauthorized.status).toBe(403);
    const restricted = await helpers.createUser({ email: 'restricted-staff@example.test', password, fullName: 'Restricted Staff', role: 'staff', organizationId });
    await testDb.pool.query(`INSERT INTO staff (event_id,user_id,email,full_name,role,permissions,status,organization_id) VALUES ($1,$2,$3,$4,'checker',$5::jsonb,'active',$6)`, [eventId, restricted.id, restricted.email, restricted.full_name, JSON.stringify({ 'registrations.read': false }), organizationId]);
    const login = await request(app).post('/api/auth/login').send({ email: restricted.email, password });
    expect((await scan(control.id, 'idk:v1:any', login.body.data.accessToken)).status).toBe(403);
    const counts = await summary(control.id);
    expect(counts.expected).toBe(counts.present + counts.pending);
  });

  it('enforces tenant RLS with a non-superuser, non-BYPASSRLS role', async () => {
    const organizationB = await testDb.pool.query(`INSERT INTO organizations (name,active_plan_id) SELECT 'Attendance Tenant B',id FROM plans WHERE plan_code='standard' RETURNING id`);
    const adminB = await helpers.createUser({ email: 'attendance-admin-b@example.test', password, fullName: 'Tenant B Admin', role: 'admin', organizationId: organizationB.rows[0].id });
    const eventB = await helpers.createEvent({ superadminId: fixtures.superadmin.id, adminId: adminB.id, organizationId: organizationB.rows[0].id, name: 'Tenant B Attendance', slug: 'tenant-b-attendance', price: 0 });
    const controlB = await testDb.pool.query(`INSERT INTO attendance_controls (organization_id,event_id,name,position,created_by) VALUES ($1,$2,'Private control',1,$3) RETURNING id`, [organizationB.rows[0].id,eventB.id,adminB.id]);
    expect((await request(app).get(`/api/events/${eventB.id}/attendance-controls/${controlB.rows[0].id}/summary`).set(auth())).status).toBe(403);
    expect((await request(app).get(`/api/events/${eventB.id}/attendance-incidents`).set(auth())).status).toBe(403);
    await testDb.pool.query(`CREATE ROLE attendance_phase4b_rls NOLOGIN NOBYPASSRLS`).catch((error) => {
      if (error.code !== '42710') throw error;
    });
    await testDb.pool.query(`GRANT USAGE ON SCHEMA public TO attendance_phase4b_rls`);
    await testDb.pool.query(`GRANT SELECT ON attendance_controls TO attendance_phase4b_rls`);
    const flags = await testDb.pool.query(`SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname='attendance_phase4b_rls'`);
    expect(flags.rows[0]).toMatchObject({ rolsuper: false, rolbypassrls: false });
    const client = await db.rawPool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE attendance_phase4b_rls');
      await client.query(`SELECT set_config('app.current_org_id',$1,true),set_config('app.is_superadmin','0',true)`, [organizationId]);
      const visible = await client.query(`SELECT DISTINCT organization_id FROM attendance_controls`);
      expect(visible.rows.every((row) => row.organization_id === organizationId)).toBe(true);
      expect(visible.rows.some((row) => row.organization_id === organizationB.rows[0].id)).toBe(false);
      const identity = await client.query(`SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user`);
      expect(identity.rows[0]).toMatchObject({ rolsuper: false, rolbypassrls: false });
      await client.query('ROLLBACK');
    } finally { client.release(); }
  });
});

