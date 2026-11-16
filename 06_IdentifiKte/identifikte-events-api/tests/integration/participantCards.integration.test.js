import request from 'supertest';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import db from '../../src/config/database.js';
import helpers from './helpers.js';
import testDb from './testDatabase.js';

const { prepareDatabase, resetDatabase, seedBaseFixtures } = helpers;
const PASSWORD = 'Password123!';

describe('Permanent participant cards', () => {
  let fixtures;
  let token;
  let organizationId;
  const profile = async (name, email = null) => {
    const identity = await testDb.pool.query('INSERT INTO participant_identities (created_in_organization_id) VALUES ($1) RETURNING id', [organizationId]);
    const result = await testDb.pool.query(`INSERT INTO organization_participant_profiles (organization_id, participant_identity_id, full_name, email)
      VALUES ($1,$2,$3,$4) RETURNING id`, [organizationId, identity.rows[0].id, name, email]);
    return result.rows[0].id;
  };
  const api = () => ({
    get: (url) => request(app).get(url).set('Authorization', `Bearer ${token}`),
    post: (url) => request(app).post(url).set('Authorization', `Bearer ${token}`),
  });

  beforeAll(async () => {
    prepareDatabase();
    await resetDatabase();
    fixtures = await seedBaseFixtures();
    organizationId = fixtures.admin.organization_id;
    const login = await request(app).post('/api/auth/login').send({ email: fixtures.admin.email, password: PASSWORD });
    token = login.body.data.accessToken;
  });
  afterAll(async () => { await resetDatabase(); await db.pool.end(); });

  it('lists, searches, shows only profile-linked event history, and issues p1 once', async () => {
    const id = await profile('Ada Participante', 'ada@example.test');
    const unlinked = await testDb.pool.query(`INSERT INTO registrations (event_id, full_name, email, phone, ticket_type, ticket_price, payment_status, additional_data, organization_id)
      VALUES ($1,'Ada Participante','old@example.test','555','General',0,'paid','{}',$2) RETURNING id`, [fixtures.paidEvent.id, organizationId]);
    const linked = await testDb.pool.query(`INSERT INTO registrations (event_id, full_name, email, phone, ticket_type, ticket_price, payment_status, additional_data, organization_id, participant_profile_id)
      VALUES ($1,'Ada Participante','linked@example.test','555','General',0,'paid','{}',$2,$3) RETURNING id`, [fixtures.paidEvent.id, organizationId, id]);
    const list = await api().get('/api/organization/participants?search=Ada');
    expect(list.status, JSON.stringify(list.body)).toBe(200);
    expect(list.body.data.participants.map((row) => row.id)).toContain(id);
    const details = await api().get(`/api/organization/participants/${id}`);
    expect(details.status).toBe(200);
    expect(details.body.data.events).toHaveLength(1);
    expect(details.body.data.events[0].registration_id).toBe(linked.rows[0].id);
    expect(details.body.data.events[0]).toMatchObject({ payment_status: 'paid', ticket_type: 'General', checked_in: false });
    expect(details.body.data.events.map((row) => row.registration_id)).not.toContain(unlinked.rows[0].id);
    const issued = await api().post(`/api/organization/participants/${id}/card/issue`).send({});
    expect(issued.status).toBe(201);
    expect(issued.body.data.qrPayload).toMatch(/^identifikte:idk:p1:[a-f0-9]{64}$/);
    const tokenValue = issued.body.data.qrPayload.split(':').at(-1);
    const stored = await testDb.pool.query('SELECT token_hash FROM participant_credentials WHERE participant_profile_id=$1', [id]);
    expect(stored.rows[0].token_hash).not.toBe(tokenValue);
    expect(JSON.stringify(stored.rows)).not.toContain(tokenValue);
    const detailAfter = await api().get(`/api/organization/participants/${id}`);
    expect(JSON.stringify(detailAfter.body)).not.toMatch(/token_hash|qrPayload|[a-f0-9]{64}/i);
    const history = await testDb.pool.query('SELECT action, metadata::text FROM participant_card_history');
    expect(history.rows.map((row) => row.action)).toContain('ISSUED');
    expect(JSON.stringify(history.rows)).not.toContain(tokenValue);
  });

  it('allows tenant-scoped card data corrections without changing the credential and rejects system field edits', async () => {
    const id = await profile('Corrección de carnet');
    const issued = await api().post(`/api/organization/participants/${id}/card/issue`).send({});
    const patch = (body) => request(app).patch(`/api/organization/participants/${id}/card-data`).set('Authorization', `Bearer ${token}`).send(body);
    expect((await patch({ document_number: '12345678', emergency_contact_name: 'Ana', emergency_contact_phone: '555' })).status).toBe(200);
    const detail = await api().get(`/api/organization/participants/${id}`);
    expect(detail.body.data.participant).toMatchObject({ document_number: '12345678', emergency_contact_name: 'Ana', emergency_contact_phone: '555' });
    expect(detail.body.data.activeCredential.id).toBe(issued.body.data.credential.id);
    expect((await patch({ qr: 'fake' })).status).toBe(400);
    const settings = await api().get('/api/organization/card-settings');
    expect(settings.status).toBe(200);
    const updated = await request(app).put('/api/organization/card-settings').set('Authorization', `Bearer ${token}`).send({ ...settings.body.data, contact_email: 'institution@example.test' });
    expect(updated.status).toBe(200);
    expect((await api().get('/api/organization/card-settings')).body.data.contact_email).toBe('institution@example.test');
  });

  it('serializes concurrent issues and allocates distinct numbers', async () => {
    const first = await profile('Concurrent One');
    const second = await profile('Concurrent Two');
    const same = await Promise.all([
      api().post(`/api/organization/participants/${first}/card/issue`).send({}),
      api().post(`/api/organization/participants/${first}/card/issue`).send({}),
    ]);
    expect(same.filter((response) => response.status === 201)).toHaveLength(1);
    const different = await Promise.all([
      api().post(`/api/organization/participants/${second}/card/issue`).send({}),
      api().post(`/api/organization/participants/${first}/card/replace`).send({ reason: 'parallel replacement' }),
    ]);
    expect(different.every((response) => response.status === 201)).toBe(true);
    const replacements = await Promise.all([
      api().post(`/api/organization/participants/${first}/card/replace`).send({ reason: 'simultaneous replacement one' }),
      api().post(`/api/organization/participants/${first}/card/replace`).send({ reason: 'simultaneous replacement two' }),
    ]);
    expect(replacements.every((response) => response.status === 201)).toBe(true);
    const numbers = await testDb.pool.query('SELECT card_number FROM participant_cards WHERE organization_id=$1 AND participant_profile_id = ANY($2::uuid[]) ORDER BY card_number', [organizationId, [first, second]]);
    expect(new Set(numbers.rows.map((row) => String(row.card_number))).size).toBe(2);
    const active = await testDb.pool.query(`SELECT COUNT(*)::int AS count FROM participant_credentials
      WHERE organization_id=$1 AND participant_profile_id=$2 AND credential_type='physical' AND status='active'`, [organizationId, first]);
    expect(active.rows[0].count).toBe(1);
    const racingProfile = await profile('Issue Replace Race');
    const race = await Promise.all([
      api().post(`/api/organization/participants/${racingProfile}/card/issue`).send({}),
      api().post(`/api/organization/participants/${racingProfile}/card/replace`).send({ reason: 'concurrent replacement' }),
    ]);
    expect(race.filter((response) => response.status === 201).length).toBeGreaterThanOrEqual(1);
    const raceState = await testDb.pool.query(`SELECT (SELECT COUNT(*)::int FROM participant_cards WHERE participant_profile_id=$1) AS cards,
      (SELECT COUNT(*)::int FROM participant_credentials WHERE participant_profile_id=$1 AND credential_type='physical' AND status='active') AS active`, [racingProfile]);
    expect(raceState.rows[0]).toEqual({ cards: 1, active: 1 });
  });

  it('requires explicit reissue for a pre-existing credential and supports replace, delivery, revocation and cancellation', async () => {
    const id = await profile('Existing Credential');
    const oldCredential = await api().post(`/api/organization/participant-profiles/${id}/credentials`).send({});
    expect(oldCredential.status).toBe(201);
    const oldToken = oldCredential.body.data.qrPayload.split(':').at(-1);
    const blocked = await api().post(`/api/organization/participants/${id}/card/issue`).send({});
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('ACTIVE_CREDENTIAL_REQUIRES_EXPLICIT_REISSUE');
    const created = await api().post(`/api/organization/participants/${id}/card/replace`).send({ reason: oldToken });
    expect(created.status).toBe(201);
    const originalNumber = created.body.data.card.card_number;
    const replaced = await api().post(`/api/organization/participants/${id}/card/replace`).send({ reason: 'damaged card' });
    expect(replaced.status).toBe(201);
    expect(replaced.body.data.card.card_number).toBe(originalNumber);
    const audit = await testDb.pool.query(`SELECT details::text FROM audit_logs WHERE organization_id=$1 AND entity='participant_credential'`, [organizationId]);
    expect(JSON.stringify(audit.rows)).not.toContain(oldToken);
    expect(JSON.stringify(audit.rows)).toContain('[redacted credential]');
    const revoked = await api().post(`/api/organization/participants/${id}/card/credential/revoke`).send({ reason: 'revocar solo QR' });
    expect(revoked.status).toBe(200);
    const stillPresent = await api().get(`/api/organization/participants/${id}`);
    expect(stillPresent.body.data.card.operational_status).toBe('ISSUED');
    expect(stillPresent.body.data.activeCredential).toBeNull();
    const reissuedAfterRevoke = await api().post(`/api/organization/participants/${id}/card/replace`).send({ reason: 'reactivar con QR nuevo' });
    expect(reissuedAfterRevoke.status).toBe(201);
    expect(reissuedAfterRevoke.body.data.card.card_number).toBe(originalNumber);
    const delivered = await api().post(`/api/organization/participants/${id}/card/deliver`).send({});
    expect(delivered.body.data.operational_status).toBe('DELIVERED');
    const cancelled = await api().post(`/api/organization/participants/${id}/card/cancel`).send({ reason: 'end of membership' });
    expect(cancelled.body.data.operational_status).toBe('CANCELLED');
    const detail = await api().get(`/api/organization/participants/${id}`);
    expect(detail.body.data.activeCredential).toBeNull();
    expect(detail.body.data.history.map((entry) => entry.action)).toContain('CANCELLED');
  });

  it('isolates profiles/cards/history with tenant API checks and forced RLS for a non-bypass role', async () => {
    const orgB = await testDb.pool.query(`INSERT INTO organizations (name,active_plan_id)
      SELECT 'Cards Tenant B',id FROM plans WHERE plan_code='standard' RETURNING id`);
    const identityB = await testDb.pool.query('INSERT INTO participant_identities (created_in_organization_id) VALUES ($1) RETURNING id', [orgB.rows[0].id]);
    const profileB = await testDb.pool.query(`INSERT INTO organization_participant_profiles (organization_id,participant_identity_id,full_name)
      VALUES ($1,$2,'Private Tenant B') RETURNING id`, [orgB.rows[0].id, identityB.rows[0].id]);
    const cardB = await testDb.pool.query(`INSERT INTO participant_cards (organization_id,participant_profile_id,card_number,issued_by)
      VALUES ($1,$2,1,$3) RETURNING id`, [orgB.rows[0].id, profileB.rows[0].id, fixtures.admin.id]);
    await testDb.pool.query(`INSERT INTO participant_card_history (card_id,organization_id,action,actor_id)
      VALUES ($1,$2,'ISSUED',$3)`, [cardB.rows[0].id, orgB.rows[0].id, fixtures.admin.id]);
    const list = await api().get('/api/organization/participants');
    expect(list.body.data.participants.some((row) => row.id === profileB.rows[0].id)).toBe(false);
    expect((await api().get(`/api/organization/participants/${profileB.rows[0].id}`)).status).toBe(404);
    expect((await api().post(`/api/organization/participants/${profileB.rows[0].id}/card/issue`).send({})).status).toBe(404);
    expect((await api().post(`/api/organization/participants/${profileB.rows[0].id}/card/replace`).send({ reason: 'tenant check' })).status).toBe(404);
    expect([404, 409]).toContain((await api().post(`/api/organization/participants/${profileB.rows[0].id}/card/deliver`).send({})).status);
    expect((await api().post(`/api/organization/participants/${profileB.rows[0].id}/card/cancel`).send({ reason: 'tenant check' })).status).toBe(404);
    expect((await api().post(`/api/organization/participants/${profileB.rows[0].id}/card/credential/revoke`).send({ reason: 'tenant check' })).status).toBe(404);

    await testDb.pool.query(`CREATE ROLE participant_cards_rls_test NOLOGIN NOSUPERUSER NOBYPASSRLS`).catch((error) => { if (error.code !== '42710') throw error; });
    await testDb.pool.query('GRANT USAGE ON SCHEMA public TO participant_cards_rls_test');
    await testDb.pool.query('GRANT SELECT ON participant_cards, participant_card_history, organization_card_counters TO participant_cards_rls_test');
    const role = (await testDb.pool.query(`SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname='participant_cards_rls_test'`)).rows[0];
    expect(role).toEqual({ rolsuper: false, rolbypassrls: false });
    const client = await db.rawPool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL ROLE participant_cards_rls_test');
      await client.query(`SELECT set_config('app.current_org_id',$1,true),set_config('app.is_superadmin','0',true)`, [organizationId]);
      const cards = await client.query('SELECT organization_id FROM participant_cards');
      const history = await client.query('SELECT organization_id FROM participant_card_history');
      expect(cards.rows.every((row) => row.organization_id === organizationId)).toBe(true);
      expect(cards.rows.some((row) => row.organization_id === orgB.rows[0].id)).toBe(false);
      expect(history.rows.every((row) => row.organization_id === organizationId)).toBe(true);
      expect(history.rows.some((row) => row.organization_id === orgB.rows[0].id)).toBe(false);
    } finally { await client.query('ROLLBACK'); client.release(); }
  });
});
