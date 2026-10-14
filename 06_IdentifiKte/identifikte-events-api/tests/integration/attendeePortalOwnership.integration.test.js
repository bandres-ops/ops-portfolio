import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Client } from 'pg';
import app from '../../src/app.js';
import db from './testDatabase.js';
import helpers from './helpers.js';
import { generateQrPayload } from '../../src/services/qrCrypto.js';

const { prepareDatabase, resetDatabase, seedBaseFixtures, createEvent, createRegistration } = helpers;
const PASSWORD = 'Password123!';

describe('attendee portal canonical ownership', () => {
  let fixtures;
  let orgA;
  let orgB;

  const createAttendee = async (email, fullName = 'Portal Attendee') => {
    const result = await db.pool.query(
      `INSERT INTO attendees(email,full_name,password_hash) VALUES($1,$2,$3) RETURNING id,email`,
      [email, fullName, await bcrypt.hash(PASSWORD, 4)]
    );
    return result.rows[0];
  };

  const tokenFor = async (attendee) => {
    const login = await request(app).post('/api/attendee/auth/login').send({ email: attendee.email, password: PASSWORD });
    expect(login.status, JSON.stringify(login.body)).toBe(200);
    return login.body.data.accessToken;
  };

  const createProfile = async ({ organizationId, attendeeId = null, identityId = null, name, email }) => {
    const identity = identityId ? { rows: [{ id: identityId }] } : await db.pool.query(
      `INSERT INTO participant_identities(created_in_organization_id,attendee_id) VALUES($1,$2) RETURNING id`,
      [organizationId, attendeeId]
    );
    const profile = await db.pool.query(
      `INSERT INTO organization_participant_profiles(organization_id,participant_identity_id,full_name,email)
       VALUES($1,$2,$3,$4) RETURNING id`,
      [organizationId, identity.rows[0].id, name, email]
    );
    return { identityId: identity.rows[0].id, profileId: profile.rows[0].id };
  };

  beforeAll(() => {
    helpers.assertTestDatabaseTarget();
    prepareDatabase();
  });
  beforeEach(async () => {
    await resetDatabase();
    fixtures = await seedBaseFixtures();
    orgA = fixtures.admin.organization_id;
    const organization = await db.pool.query(
      `INSERT INTO organizations(name,active_plan_id) SELECT 'Portal Tenant B',id FROM plans WHERE plan_code='standard' RETURNING id`
    );
    orgB = organization.rows[0].id;
  });
  afterAll(async () => {
    await resetDatabase();
    await db.pool.end();
  });

  it('lists only linked profiles across organizations and registrations by profile ID', async () => {
    const account = await createAttendee('owned@example.test');
    const ownA = await createProfile({ organizationId: orgA, attendeeId: account.id, name: 'Owned A', email: 'same@example.test' });
    const ownB = await createProfile({ organizationId: orgB, identityId: ownA.identityId, name: 'Owned B', email: 'other@example.test' });
    const foreign = await createProfile({ organizationId: orgA, name: 'Foreign', email: account.email });
    const eventA = await createEvent({ superadminId: fixtures.superadmin.id, adminId: fixtures.admin.id, organizationId: orgA, name: 'Owned Event A', slug: 'owned-event-a', price: 0 });
    const eventB = await createEvent({ superadminId: fixtures.superadmin.id, adminId: fixtures.admin.id, organizationId: orgB, name: 'Owned Event B', slug: 'owned-event-b', price: 0 });
    const linked = await createRegistration({ eventId: eventA.id, organizationId: orgA, fullName: 'Registration A', email: 'other@example.test', paymentStatus: 'paid' });
    const linkedB = await createRegistration({ eventId: eventB.id, organizationId: orgB, fullName: 'Registration B', email: 'other@example.test', paymentStatus: 'paid' });
    const unlinked = await createRegistration({ eventId: eventA.id, organizationId: orgA, fullName: 'Legacy', email: account.email, paymentStatus: 'paid' });
    const foreignRegistration = await createRegistration({ eventId: eventA.id, organizationId: orgA, fullName: 'Foreign registration', email: 'foreign-registration@example.test', paymentStatus: 'paid' });
    await db.pool.query('UPDATE registrations_base SET participant_profile_id=$1 WHERE id=$2', [ownA.profileId, linked.id]);
    await db.pool.query('UPDATE registrations_base SET participant_profile_id=$1 WHERE id=$2', [ownB.profileId, linkedB.id]);
    await db.pool.query('UPDATE registrations_base SET participant_profile_id=$1 WHERE id=$2', [foreign.profileId, foreignRegistration.id]);
    await db.pool.query('UPDATE registrations_base SET qr_code=NULL WHERE id=$1', [linked.id]);
    await db.pool.query(`INSERT INTO participant_cards(organization_id,participant_profile_id,card_number,issued_by)
      VALUES($1,$2,7001,$4),($1,$3,7002,$4)`, [orgA, ownA.profileId, foreign.profileId, fixtures.admin.id]);

    const token = await tokenFor(account);
    const auth = { Authorization: `Bearer ${token}` };
    const organizations = await request(app).get('/api/attendee/organizations').set(auth).expect(200);
    expect(organizations.headers['cache-control']).toContain('no-store');
    expect(organizations.body.data.organizations.map((row) => row.id).sort()).toEqual([orgA, orgB].sort());
    expect(JSON.stringify(organizations.body)).not.toContain(account.email);
    const events = await request(app).get('/api/attendee/events').set(auth).expect(200);
    expect(events.body.data.events.map((row) => row.registrationId).sort()).toEqual([linked.id, linkedB.id].sort());
    expect(events.body.data.events.map((row) => row.registrationId)).not.toContain(unlinked.id);
    expect(events.body.data.events.map((row) => row.registrationId)).not.toContain(foreignRegistration.id);
    const cards = await request(app).get('/api/attendee/cards').set(auth).expect(200);
    expect(cards.body.data.cards).toHaveLength(1);
    expect(cards.body.data.cards[0].participantName).toBe('Owned A');
    expect(JSON.stringify(cards.body)).not.toContain(account.email);
    const history = await request(app).get('/api/attendee/profile/history').set(auth).expect(200);
    expect(history.body.data.allPurchases.map((row) => row.id).sort()).toEqual([linked.id, linkedB.id].sort());
    const exportResponse = await request(app).get('/api/attendee/profile/export').set(auth).expect(200);
    expect(exportResponse.body.data.registrations.map((row) => row.id).sort()).toEqual([linked.id, linkedB.id].sort());
    await db.pool.query('UPDATE attendees SET email=$1 WHERE id=$2', ['changed-account-email@example.test', account.id]);
    expect((await request(app).get('/api/attendee/organizations').set(auth).expect(200)).body.data.organizations).toHaveLength(2);
    const detail = await request(app).get(`/api/attendee/events/${linked.id}`).set(auth).expect(200);
    expect(detail.body.data.registration).toMatchObject({ id: linked.id, qrAvailable: false });
    expect(detail.body.data.registration).not.toHaveProperty('eventQr');
    const eventSecret = 'test-qr-secret';
    const validQr = generateQrPayload(eventA.id, linked.id, eventSecret);
    await db.pool.query("UPDATE events_base SET settings=settings || jsonb_build_object('qr_secret',$1::text) WHERE id=$2", [eventSecret, eventA.id]);
    await db.pool.query('UPDATE registrations_base SET qr_code=$1 WHERE id=$2', [`idk:v1:${eventA.id}:${linked.id}:${'a'.repeat(22)}`, linked.id]);
    const invalidDetail = await request(app).get(`/api/attendee/events/${linked.id}`).set(auth).expect(200);
    expect(invalidDetail.body.data.registration.qrAvailable).toBe(false);
    await db.pool.query('UPDATE registrations_base SET qr_code=$1 WHERE id=$2', [validQr, linked.id]);
    const validDetail = await request(app).get(`/api/attendee/events/${linked.id}`).set(auth).expect(200);
    expect(validDetail.body.data.registration).toMatchObject({ qrAvailable: true, eventQr: validQr });
    await request(app).get(`/api/attendee/events/${unlinked.id}`).set(auth).expect(404);
    await request(app).get(`/api/attendee/events/${foreignRegistration.id}`).set(auth).expect(404);
    await request(app).post('/api/attendee/profile/wallet/transfer/initiate').set(auth)
      .send({ ticket_id: unlinked.id, to_email: 'recipient@example.test' }).expect(404);
    await request(app).post('/api/attendee/profile/wallet/transfer/initiate').set(auth)
      .send({ ticket_id: foreignRegistration.id, to_email: 'recipient@example.test' }).expect(404);
    expect(foreign.profileId).toBeTruthy();
  });

  it('fails closed for email-only and legacy-registration candidates without disclosing them', async () => {
    const account = await createAttendee('claim@example.test');
    const candidateA = await createProfile({ organizationId: orgA, name: 'Claim Candidate A', email: account.email });
    const candidateB = await createProfile({ organizationId: orgB, name: 'Claim Candidate B', email: account.email });
    const event = await createEvent({ superadminId: fixtures.superadmin.id, adminId: fixtures.admin.id, organizationId: orgA, name: 'Legacy Claim Event', slug: 'legacy-claim-event', price: 0 });
    await createRegistration({ eventId: event.id, organizationId: orgA, fullName: 'Legacy email only', email: account.email, paymentStatus: 'paid' });
    const auth = { Authorization: `Bearer ${await tokenFor(account)}` };
    const response = await request(app).post('/api/attendee/identity-links/request').set(auth)
      .send({ profileId: candidateA.profileId }).expect(200);
    expect(response.body.data.message).toMatch(/no es posible vincular perfiles automáticamente/i);
    expect(JSON.stringify(response.body)).not.toMatch(/Claim Candidate|organization|profileId/i);
    expect((await db.pool.query("SELECT count(*)::int AS n FROM email_jobs WHERE job_type='attendee_identity_link'")).rows[0].n).toBe(0);
    expect((await db.pool.query('SELECT count(*)::int AS n FROM attendee_identity_link_challenges')).rows[0].n).toBe(0);
    expect((await db.pool.query('SELECT action_code,reason_code FROM attendee_identity_link_audit')).rows)
      .toContainEqual({ action_code: 'REQUESTED', reason_code: 'NO_VERIFIABLE_CANDIDATE_SOURCE' });
    expect((await db.pool.query('SELECT attendee_id FROM participant_identities WHERE id=ANY($1::uuid[]) ORDER BY id', [[candidateA.identityId, candidateB.identityId]])).rows)
      .toEqual([{ attendee_id: null }, { attendee_id: null }]);
  });

  it('does not take over an already-linked identity and preserves ownership when emails change', async () => {
    const account = await createAttendee('linked-account@example.test');
    const own = await createProfile({ organizationId: orgA, attendeeId: account.id, name: 'Owned Profile', email: 'profile-contact@example.test' });
    const foreign = await createProfile({ organizationId: orgB, name: 'Unlinked Same Email', email: account.email });
    const auth = { Authorization: `Bearer ${await tokenFor(account)}` };
    await request(app).post('/api/attendee/identity-links/request').set(auth).send({}).expect(200);
    await db.pool.query('UPDATE attendees SET email=$1 WHERE id=$2', ['new-account-email@example.test', account.id]);
    await db.pool.query('UPDATE organization_participant_profiles SET email=$1 WHERE id=$2', ['new-profile-email@example.test', own.profileId]);
    expect((await request(app).get('/api/attendee/organizations').set(auth).expect(200)).body.data.organizations.map((row) => row.id)).toEqual([orgA]);
    expect((await db.pool.query('SELECT attendee_id FROM participant_identities WHERE id=$1', [own.identityId])).rows[0].attendee_id).toBe(account.id);
    expect((await db.pool.query('SELECT attendee_id FROM participant_identities WHERE id=$1', [foreign.identityId])).rows[0].attendee_id).toBeNull();
  });

  it('rejects a formerly issued challenge after the identity has changed status', async () => {
    const account = await createAttendee('stale-challenge@example.test');
    const candidate = await createProfile({ organizationId: orgA, name: 'Stale Candidate', email: account.email });
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    await db.pool.query('INSERT INTO attendee_identity_link_challenges(attendee_id,participant_identity_id,token_hash,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL \'15 minutes\')', [account.id, candidate.identityId, tokenHash]);
    const other = await createAttendee('identity-taken@example.test');
    await db.pool.query('UPDATE participant_identities SET attendee_id=$1 WHERE id=$2', [other.id, candidate.identityId]);
    await request(app).post('/api/attendee/identity-links/confirm')
      .set({ Authorization: `Bearer ${await tokenFor(account)}` }).send({ token }).expect(400);
    expect((await db.pool.query('SELECT attendee_id FROM participant_identities WHERE id=$1', [candidate.identityId])).rows[0].attendee_id).toBe(other.id);
    expect((await db.pool.query('SELECT consumed_at FROM attendee_identity_link_challenges WHERE token_hash=$1', [tokenHash])).rows[0].consumed_at).toBeTruthy();
  });

  it('keeps an accepted transfer unowned until a separate authorized profile association', async () => {
    const sender = await createAttendee('transfer-sender@example.test');
    const recipient = await createAttendee('transfer-recipient@example.test');
    const thirdParty = await createAttendee('transfer-third@example.test');
    const senderProfile = await createProfile({ organizationId: orgA, attendeeId: sender.id, name: 'Sender Profile', email: sender.email });
    const event = await createEvent({ superadminId: fixtures.superadmin.id, adminId: fixtures.admin.id, organizationId: orgA, name: 'Transfer ownership event', slug: 'transfer-ownership-event', price: 0 });
    const registration = await createRegistration({ eventId: event.id, organizationId: orgA, fullName: 'Transferred ticket', email: sender.email, paymentStatus: 'paid' });
    await db.pool.query('UPDATE registrations_base SET participant_profile_id=$1 WHERE id=$2', [senderProfile.profileId, registration.id]);
    const senderAuth = { Authorization: `Bearer ${await tokenFor(sender)}` };
    const recipientAuth = { Authorization: `Bearer ${await tokenFor(recipient)}` };
    const thirdAuth = { Authorization: `Bearer ${await tokenFor(thirdParty)}` };
    expect((await request(app).get('/api/attendee/events').set(senderAuth).expect(200)).body.data.events.map((row) => row.registrationId)).toContain(registration.id);

    // Ticket transfer acceptance deliberately clears the sender's canonical
    // profile association. The recipient is not assigned ownership by email.
    await db.pool.query('UPDATE registrations_base SET email=$1,participant_profile_id=NULL WHERE id=$2', [recipient.email, registration.id]);
    for (const auth of [senderAuth, recipientAuth, thirdAuth]) {
      expect((await request(app).get('/api/attendee/events').set(auth).expect(200)).body.data.events.map((row) => row.registrationId)).not.toContain(registration.id);
      await request(app).get(`/api/attendee/events/${registration.id}`).set(auth).expect(404);
    }

    // Model the later explicit, authorized association (the administrative
    // linking flow is outside 8B); once participant_profile_id is set, only
    // the newly linked account can see it.
    const recipientProfile = await createProfile({ organizationId: orgA, attendeeId: recipient.id, name: 'Recipient Profile', email: recipient.email });
    await db.pool.query('UPDATE registrations_base SET participant_profile_id=$1 WHERE id=$2', [recipientProfile.profileId, registration.id]);
    expect((await request(app).get('/api/attendee/events').set(senderAuth).expect(200)).body.data.events.map((row) => row.registrationId)).not.toContain(registration.id);
    expect((await request(app).get('/api/attendee/events').set(recipientAuth).expect(200)).body.data.events.map((row) => row.registrationId)).toContain(registration.id);
    expect((await request(app).get('/api/attendee/events').set(thirdAuth).expect(200)).body.data.events.map((row) => row.registrationId)).not.toContain(registration.id);
  });

  it('enforces profile and registration ownership under a non-superuser, non-bypass RLS role', async () => {
    const account = await createAttendee('rls-owner@example.test');
    const own = await createProfile({ organizationId: orgA, attendeeId: account.id, name: 'RLS Owned', email: account.email });
    const foreign = await createProfile({ organizationId: orgA, name: 'RLS Foreign', email: 'different-rls@example.test' });
    const foreignAttendee = await createAttendee('rls-foreign-owner@example.test');
    const event = await createEvent({ superadminId: fixtures.superadmin.id, adminId: fixtures.admin.id, organizationId: orgA, name: 'RLS Event', slug: 'rls-event', price: 0 });
    const ownReg = await createRegistration({ eventId: event.id, organizationId: orgA, fullName: 'Owned registration', email: account.email, paymentStatus: 'paid' });
    const foreignReg = await createRegistration({ eventId: event.id, organizationId: orgA, fullName: 'Foreign registration', email: 'different-rls@example.test', paymentStatus: 'paid' });
    await db.pool.query('UPDATE registrations_base SET participant_profile_id=$1 WHERE id=$2', [own.profileId, ownReg.id]);
    await db.pool.query('UPDATE registrations_base SET participant_profile_id=$1 WHERE id=$2', [foreign.profileId, foreignReg.id]);
    const ownChallenge = (await db.pool.query(`INSERT INTO attendee_identity_link_challenges(attendee_id,participant_identity_id,token_hash,expires_at)
      VALUES($1,$2,$3,NOW()+INTERVAL '10 minutes') RETURNING id`, [account.id, own.identityId, '1'.repeat(64)])).rows[0].id;
    const foreignChallenge = (await db.pool.query(`INSERT INTO attendee_identity_link_challenges(attendee_id,participant_identity_id,token_hash,expires_at)
      VALUES($1,$2,$3,NOW()+INTERVAL '10 minutes') RETURNING id`, [foreignAttendee.id, foreign.identityId, '2'.repeat(64)])).rows[0].id;
    const ownAudit = (await db.pool.query(`INSERT INTO attendee_identity_link_audit(attendee_id,participant_identity_id,action_code,reason_code)
      VALUES($1,$2,'REQUESTED','TEST') RETURNING id`, [account.id, own.identityId])).rows[0].id;
    const foreignAudit = (await db.pool.query(`INSERT INTO attendee_identity_link_audit(attendee_id,participant_identity_id,action_code,reason_code)
      VALUES($1,$2,'REQUESTED','TEST') RETURNING id`, [foreignAttendee.id, foreign.identityId])).rows[0].id;

    const target = new URL(process.env.TEST_DATABASE_URL);
    const databaseName = target.pathname.slice(1);
    const role = `attendee_portal_rls_${process.pid}`;
    await db.pool.query(`CREATE ROLE ${role} LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD 'phase8b-test-role'`);
    let client;
    try {
      await db.pool.query(`GRANT CONNECT ON DATABASE ${databaseName} TO ${role}`);
      await db.pool.query(`GRANT USAGE ON SCHEMA public TO ${role}`);
      await db.pool.query(`GRANT SELECT ON organizations,events_base,registrations_base,participant_identities,organization_participant_profiles,attendee_identity_link_challenges,attendee_identity_link_audit TO ${role}`);
      client = new Client({ host: target.hostname, port: Number(target.port), database: databaseName, user: role, password: 'phase8b-test-role' });
      await client.connect();
      const roleState = await client.query('SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user');
      expect(roleState.rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.current_org_id','',true),set_config('app.current_attendee_id',$1,true),set_config('app.attendee_identity_ids',$2,true),set_config('app.is_superadmin','0',true)", [account.id, `{${own.identityId}}`]);
      const profiles = await client.query('SELECT id FROM organization_participant_profiles WHERE id=ANY($1::uuid[]) ORDER BY id', [[own.profileId, foreign.profileId]]);
      expect(profiles.rows.map((row) => row.id)).toEqual([own.profileId]);
      const registrations = await client.query('SELECT id FROM registrations_base WHERE id=ANY($1::uuid[])', [[ownReg.id, foreignReg.id]]);
      expect(registrations.rows.map((row) => row.id)).toEqual([ownReg.id]);
      expect((await client.query('SELECT id FROM attendee_identity_link_challenges WHERE id=ANY($1::uuid[]) ORDER BY id', [[ownChallenge, foreignChallenge]])).rows.map((row) => row.id)).toEqual([ownChallenge]);
      expect((await client.query('SELECT id FROM attendee_identity_link_audit WHERE id=ANY($1::uuid[]) ORDER BY id', [[ownAudit, foreignAudit]])).rows.map((row) => row.id)).toEqual([ownAudit]);
      await client.query('COMMIT');
    } finally {
      if (client) await client.end();
      await db.pool.query(`DROP OWNED BY ${role}`);
      await db.pool.query(`DROP ROLE IF EXISTS ${role}`);
    }
  });

  it('returns card metadata without p1 material and unlinks the identity on account deletion', async () => {
    const account = await createAttendee('card-owner@example.test');
    const own = await createProfile({ organizationId: orgA, attendeeId: account.id, name: 'Card Owner', email: account.email });
    const issuer = fixtures.admin.id;
    await db.pool.query(`INSERT INTO participant_cards(organization_id,participant_profile_id,card_number,issued_by)
      VALUES($1,$2,27,$3)`, [orgA, own.profileId, issuer]);
    await db.pool.query(`INSERT INTO participant_credentials(organization_id,participant_profile_id,credential_type,status,token_hash,issued_by)
      VALUES($1,$2,'physical','active',$3,$4)`, [orgA, own.profileId, 'f'.repeat(64), issuer]);
    const loginToken = await tokenFor(account);
    const auth = { Authorization: `Bearer ${loginToken}` };
    const cards = await request(app).get('/api/attendee/cards').set(auth).expect(200);
    const serialized = JSON.stringify(cards.body);
    expect(cards.body.data.cards[0]).toMatchObject({ participantName: 'Card Owner', card: { cardNumber: '000027' }, credential: { status: 'active' } });
    expect(serialized).not.toMatch(/token_hash|qr|f{64}|revoke_reason/i);
    await request(app).delete('/api/attendee/profile/account').set(auth).expect(200);
    const retained = await db.pool.query(`SELECT i.attendee_id,p.id AS profile_id,r.id AS registration_id
      FROM participant_identities i JOIN organization_participant_profiles p ON p.participant_identity_id=i.id
      LEFT JOIN registrations_base r ON r.participant_profile_id=p.id WHERE i.id=$1`, [own.identityId]);
    expect(retained.rows[0].attendee_id).toBeNull();
    expect(retained.rows[0].profile_id).toBe(own.profileId);
  });
});
