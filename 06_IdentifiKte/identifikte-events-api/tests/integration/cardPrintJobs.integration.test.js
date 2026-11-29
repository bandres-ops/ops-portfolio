import request from 'supertest';
import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import app from '../../src/app.js';
import db from '../../src/config/database.js';
import helpers from './helpers.js';
import testDb from './testDatabase.js';

const require = createRequire(import.meta.url);
const vault = require('../../src/services/cardPrintVault.js');
const renderer = require('../../src/services/cardPrintRenderer.js');
const printService = require('../../src/services/cardPrintJobService.js');
const participantCardService = require('../../src/services/participantCardService.js');
const PASSWORD = 'Password123!';
const validLayout = () => ({
  width_mm: 85.6, height_mm: 53.98, orientation: 'LANDSCAPE', bleed_mm: 0, safe_margin_mm: 3,
  front: { background: { color: '#ffffff' }, elements: [
    { id: crypto.randomUUID(), type: 'DYNAMIC_TEXT', x_mm: 4, y_mm: 5, width_mm: 42, height_mm: 8, rotation_deg: 0, z_index: 1, visible: true, style: { font_family: 'INTER', font_size_mm: 4, font_weight: '600', align: 'start', color: '#17202a', line_height: 1.2 }, data: { field: 'participant.full_name' } },
    { id: crypto.randomUUID(), type: 'DYNAMIC_TEXT', x_mm: 4, y_mm: 15, width_mm: 42, height_mm: 8, rotation_deg: 0, z_index: 2, visible: true, style: { font_family: 'INTER', font_size_mm: 4, font_weight: '600', align: 'start', color: '#17202a', line_height: 1.2 }, data: { field: 'card.card_number' } },
    { id: crypto.randomUUID(), type: 'QR', x_mm: 55, y_mm: 14, width_mm: 25, height_mm: 25, rotation_deg: 0, z_index: 3, visible: true, style: {}, data: { field: 'credential.qr' } },
  ] },
  back: { background: { color: '#eeeeee' }, elements: [] },
});

describe('tenant-scoped card print jobs and encrypted vault', () => {
  let fixtures; let token; let organizationId; let profileId; let templateId; let versionId;
  const auth = () => ({
    get: (url) => request(app).get(url).set('Authorization', `Bearer ${token}`),
    post: (url) => request(app).post(url).set('Authorization', `Bearer ${token}`),
  });
  const createProfile = async (name = 'Ada Lovelace') => {
    const identity = await testDb.pool.query('INSERT INTO participant_identities(created_in_organization_id) VALUES($1) RETURNING id', [organizationId]);
    const profile = await testDb.pool.query(`INSERT INTO organization_participant_profiles(organization_id,participant_identity_id,full_name,email,phone)
      VALUES($1,$2,$3,'private@example.test','555-0100') RETURNING id`, [organizationId, identity.rows[0].id, name]);
    return profile.rows[0].id;
  };
  const createJob = async (ids, key = crypto.randomUUID(), extra = {}) => auth().post('/api/organization/card-print-jobs').send({ profileIds: ids, templateId, templateVersionId: versionId, idempotencyKey: key, ...extra });

  beforeAll(async () => {
    helpers.prepareDatabase(); await helpers.resetDatabase(); fixtures = await helpers.seedBaseFixtures(); organizationId = fixtures.admin.organization_id;
    token = (await request(app).post('/api/auth/login').send({ email: fixtures.admin.email, password: PASSWORD })).body.data.accessToken;
    profileId = await createProfile();
    const created = await auth().post('/api/organization/card-templates').send({ name: 'Carnet de lote', layout: validLayout() });
    expect(created.status).toBe(201); templateId = created.body.data.id;
    const published = await auth().post(`/api/organization/card-templates/${templateId}/publish`).send({});
    expect(published.status).toBe(200); versionId = published.body.data.id;
  });
  afterAll(async () => { await helpers.resetDatabase(); await db.pool.end(); });

  it('preflights, requires replacement consent, is idempotent under concurrent retry, and recovers without reissue', async () => {
    const tooLarge = await auth().post('/api/organization/card-print-jobs/preflight').send({ profileIds: Array.from({ length: 26 }, () => crypto.randomUUID()), templateId, templateVersionId: versionId });
    expect(tooLarge.status).toBe(400);
    const preflight = await auth().post('/api/organization/card-print-jobs/preflight').send({ profileIds: [profileId], templateId, templateVersionId: versionId });
    expect(preflight.status, JSON.stringify(preflight.body)).toBe(200); expect(preflight.body.data.counts.NEEDS_ISSUE).toBe(1);
    const idempotencyKey = crypto.randomUUID();
    const [a, b] = await Promise.all([createJob([profileId], idempotencyKey), createJob([profileId], idempotencyKey)]);
    expect(a.status, JSON.stringify(a.body)).toBe(201); expect(b.status, JSON.stringify(b.body)).toBe(201); expect(a.body.data.id).toBe(b.body.data.id);
    expect(JSON.stringify(a.body)).not.toMatch(/idk:p1|token_hash|ciphertext|auth_tag/i);
    const jobId = a.body.data.id;
    const blocked = await auth().post('/api/organization/card-print-jobs/preflight').send({ profileIds: [profileId], templateId, templateVersionId: versionId });
    expect(blocked.body.data.participants[0]).toMatchObject({ classification: 'BLOCKED_INVALID', operation: null, openJobId: jobId });
    const beforePrepare = await auth().get(`/api/organization/card-print-jobs/${jobId}`);
    expect(beforePrepare.body.data.status).toBe('DRAFT');
    expect(JSON.stringify(beforePrepare.body)).not.toMatch(/idk:p1|token_hash|ciphertext|auth_tag/i);

    const prepare = await auth().post(`/api/organization/card-print-jobs/${jobId}/prepare`).send({});
    expect(prepare.status, JSON.stringify(prepare.body)).toBe(200); expect(prepare.body.data.status).toBe('READY');
    expect(JSON.stringify(prepare.body)).not.toMatch(/idk:p1|token_hash|ciphertext|auth_tag/i);
    const stored = await testDb.pool.query(`SELECT i.id,i.credential_id,v.* FROM card_print_job_items i JOIN card_print_job_vault v ON v.item_id=i.id WHERE i.job_id=$1`, [jobId]);
    expect(stored.rows).toHaveLength(1);
    const secret = vault.decryptPayload({ envelope: stored.rows[0], organizationId, jobId, itemId: stored.rows[0].id, credentialId: stored.rows[0].credential_id, env: process.env });
    const tokenPart = secret.split(':').at(-1);
    expect(secret).toMatch(/^identifikte:idk:p1:[a-f0-9]{64}$/);
    expect(stored.rows[0].ciphertext.includes(Buffer.from(secret))).toBe(false);
    const credential = await testDb.pool.query('SELECT token_hash FROM participant_credentials WHERE id=$1', [stored.rows[0].credential_id]);
    expect(credential.rows[0].token_hash).toBe(crypto.createHash('sha256').update(tokenPart).digest('hex'));

    const tables = await testDb.pool.query(`SELECT
      (SELECT COALESCE(string_agg(row_to_json(t)::text,''),'') FROM card_print_jobs t WHERE id=$1) ||
      (SELECT COALESCE(string_agg(row_to_json(t)::text,''),'') FROM card_print_job_items t WHERE job_id=$1) ||
      (SELECT COALESCE(string_agg(row_to_json(t)::text,''),'') FROM participant_card_history t WHERE card_id=(SELECT participant_card_id FROM card_print_job_items WHERE job_id=$1 LIMIT 1)) ||
      (SELECT COALESCE(string_agg(details::text,''),'') FROM audit_logs WHERE entity_id=$1) AS serialized`, [jobId]);
    expect(tables.rows[0].serialized).not.toContain(secret); expect(tables.rows[0].serialized).not.toContain(tokenPart);

    const failPdf = vi.spyOn(renderer, 'pdfFromSvgs').mockRejectedValueOnce(new Error(`sanitized failure ${secret}`));
    const failed = await auth().get(`/api/organization/card-print-jobs/${jobId}/download`);
    expect(failed.status).toBe(409); expect(JSON.stringify(failed.body)).not.toContain(secret);
    failPdf.mockRestore();
    const retried = await auth().post(`/api/organization/card-print-jobs/${jobId}/prepare`).send({});
    expect(retried.body.data.status).toBe('READY');
    expect((await testDb.pool.query('SELECT COUNT(*)::int AS count FROM participant_credentials WHERE participant_profile_id=$1', [profileId])).rows[0].count).toBe(1);
    const recovered = (await testDb.pool.query(`SELECT i.credential_id,i.id,s.key_version,s.nonce,s.ciphertext,s.auth_tag
      FROM card_print_job_items i JOIN card_print_job_vault s ON s.item_id=i.id WHERE i.job_id=$1`, [jobId])).rows[0];
    expect(recovered.credential_id).toBe(stored.rows[0].credential_id);
    expect(vault.decryptPayload({ envelope: recovered, organizationId, jobId, itemId: recovered.id, credentialId: recovered.credential_id, env: process.env })).toBe(secret);
    const downloaded = await auth().get(`/api/organization/card-print-jobs/${jobId}/download`);
    const failedJob = await testDb.pool.query('SELECT failure_code FROM card_print_jobs WHERE id=$1', [jobId]);
    expect(downloaded.status, `${JSON.stringify(downloaded.body)} failure=${failedJob.rows[0]?.failure_code}`).toBe(200); expect(downloaded.headers['content-type']).toContain('application/pdf');
    expect(downloaded.headers['cache-control']).toContain('no-store');
    expect(downloaded.headers['content-disposition']).not.toContain(secret);
    expect(downloaded.headers['content-disposition']).not.toContain(tokenPart);
    const documentId=downloaded.headers['x-card-print-document-id'];
    expect(documentId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(downloaded.headers['x-card-print-document-sequence']).toBe('1');
    const indexed=(await auth().get(`/api/organization/card-print-history/${jobId}`)).body.data;
    expect(indexed.documents[0].id).toBe(documentId);
    expect(indexed.documents[0].entries[0]).toMatchObject({participant_profile_id:profileId,front_page:1,back_page:2});
    expect(JSON.stringify(indexed)).not.toContain(secret);
    const indexCount=(await testDb.pool.query('SELECT COUNT(*)::int AS n FROM card_print_documents WHERE job_id=$1',[jobId])).rows[0].n;
    expect(indexCount).toBe(1);
    const searchHistory=await auth().get('/api/organization/card-print-history?search='+encodeURIComponent(profileId));
    expect(searchHistory.status).toBe(200);expect(searchHistory.body.data.total).toBeGreaterThan(0);
    const listAfterDownload = await auth().get('/api/organization/participants');
    const downloadedParticipant = listAfterDownload.body.data.participants.find(item => item.id === profileId);
    expect(downloadedParticipant.pdf_downloaded_at).toBeTruthy();
    expect(downloadedParticipant.physically_printed_at).toBeNull();
    const physical = await auth().post(`/api/organization/participants/${profileId}/card/printed`).send({});
    expect(physical.status).toBe(200);
    const detail = await auth().get(`/api/organization/participants/${profileId}`);
    expect(detail.body.data.card.physically_printed_at).toBeTruthy();
    expect(detail.body.data.card.pdf_downloaded_at).toBeTruthy();
    const completed = await auth().post(`/api/organization/card-print-jobs/${jobId}/complete`).send({});
    expect(completed.body.data.status).toBe('COMPLETED');
  }, 90000);

  it('retries only the failed items after partial issuance and does not reissue ready items', async () => {
    const firstProfile = await createProfile('Partial batch first');
    const secondProfile = await createProfile('Partial batch second');
    const created = await createJob([firstProfile, secondProfile]); expect(created.status).toBe(201);
    const originalIssue = participantCardService.issueCard;
    const issueSpy = vi.spyOn(participantCardService, 'issueCard')
      .mockImplementationOnce((args) => originalIssue(args))
      .mockRejectedValueOnce(new Error('injected item failure'));
    const partial = await auth().post(`/api/organization/card-print-jobs/${created.body.data.id}/prepare`).send({});
    issueSpy.mockRestore();
    expect(partial.status).toBe(200); expect(partial.body.data.status).toBe('FAILED');
    expect(partial.body.data.items.filter((item) => item.status === 'READY')).toHaveLength(1);
    expect(partial.body.data.items.filter((item) => item.status === 'FAILED')).toHaveLength(1);
    const retried = await auth().post(`/api/organization/card-print-jobs/${created.body.data.id}/prepare`).send({});
    expect(retried.status).toBe(200); expect(retried.body.data.status).toBe('READY');
    const credentialCounts = await testDb.pool.query(`SELECT participant_profile_id,COUNT(*)::int AS count FROM participant_credentials
      WHERE participant_profile_id=ANY($1::uuid[]) GROUP BY participant_profile_id`, [[firstProfile, secondProfile]]);
    expect(credentialCounts.rows).toHaveLength(2);
    expect(credentialCounts.rows.every((row) => row.count === 1)).toBe(true);
  }, 90000);

  it('replaces the active p1 only after explicit confirmation and preserves card number', async () => {
    const previous = await testDb.pool.query(`SELECT pc.id,pc.status,c.card_number FROM participant_credentials pc
      JOIN participant_cards c ON c.participant_profile_id=pc.participant_profile_id AND c.organization_id=pc.organization_id
      WHERE pc.participant_profile_id=$1 AND pc.status='active'`, [profileId]);
    expect(previous.rows).toHaveLength(1);
    const body = { profileIds: [profileId], templateId, templateVersionId: versionId };
    const preflight = await auth().post('/api/organization/card-print-jobs/preflight').send(body);
    expect(preflight.body.data.counts.NEEDS_REPLACE).toBe(1);
    const idempotencyKey = crypto.randomUUID();
    expect((await createJob([profileId], idempotencyKey)).status).toBe(409);
    const created = await createJob([profileId], idempotencyKey, { confirmReplacements: true });
    expect(created.status).toBe(201);
    const prepared = await auth().post(`/api/organization/card-print-jobs/${created.body.data.id}/prepare`).send({});
    expect(prepared.body.data.status).toBe('READY');
    const after = await testDb.pool.query(`SELECT pc.id,pc.status,c.card_number FROM participant_credentials pc
      JOIN participant_cards c ON c.participant_profile_id=pc.participant_profile_id AND c.organization_id=pc.organization_id
      WHERE pc.participant_profile_id=$1 ORDER BY pc.issued_at DESC`, [profileId]);
    expect(after.rows).toHaveLength(2); expect(after.rows.filter((row) => row.status === 'active')).toHaveLength(1);
    expect(after.rows.find((row) => row.id === previous.rows[0].id).status).toBe('revoked');
    expect(after.rows[0].card_number).toEqual(after.rows[1].card_number);
  });

  it('blocks download after concurrent credential cancellation without silently issuing another p1', async () => {
    const profile = await createProfile('Katherine Johnson');
    const job = await createJob([profile]); expect(job.status).toBe(201);
    const prepared = await auth().post(`/api/organization/card-print-jobs/${job.body.data.id}/prepare`).send({});
    expect(prepared.body.data.status).toBe('READY');
    const cancelled = await auth().post(`/api/organization/participants/${profile}/card/cancel`).send({ reason: 'cancel during card print job' });
    expect(cancelled.status).toBe(200);
    const download = await auth().get(`/api/organization/card-print-jobs/${job.body.data.id}/download`);
    expect(download.status).toBe(409); expect(download.body.error.code).toBe('CARD_PRINT_CREDENTIAL_CHANGED');
    const current = await auth().get(`/api/organization/card-print-jobs/${job.body.data.id}`);
    expect(current.body.data.status).toBe('FAILED'); expect(current.body.data.items[0].status).toBe('BLOCKED');
    expect((await testDb.pool.query('SELECT COUNT(*)::int AS count FROM participant_credentials WHERE participant_profile_id=$1', [profile])).rows[0].count).toBe(1);
    expect((await auth().post(`/api/organization/card-print-jobs/${job.body.data.id}/prepare`).send({})).status).toBe(409);
  });

  it('reserves a participant for only one simultaneously created job', async () => {
    const profile = await createProfile('Dorothy Vaughan');
    const [left, right] = await Promise.all([createJob([profile]), createJob([profile])]);
    expect([left.status, right.status].sort()).toEqual([201, 409]);
    expect((await testDb.pool.query('SELECT COUNT(*)::int AS count FROM card_print_job_items WHERE participant_profile_id=$1 AND status IN (\'PENDING\',\'READY\')', [profile])).rows[0].count).toBe(1);
    expect((await testDb.pool.query('SELECT COUNT(*)::int AS count FROM participant_credentials WHERE participant_profile_id=$1', [profile])).rows[0].count).toBe(0);
    const winner = left.status === 201 ? left.body.data : right.body.data;
    const simultaneous = await Promise.all([
      auth().post(`/api/organization/card-print-jobs/${winner.id}/prepare`).send({}),
      auth().post(`/api/organization/card-print-jobs/${winner.id}/prepare`).send({}),
    ]);
    expect(simultaneous.every((response) => response.status === 200 && response.body.data.status === 'READY')).toBe(true);
    const finalState = await testDb.pool.query(`SELECT COUNT(*) FILTER(WHERE status='active')::int AS active,
      COUNT(*)::int AS total FROM participant_credentials WHERE participant_profile_id=$1 AND credential_type='physical'`, [profile]);
    expect(finalState.rows[0]).toEqual({ active: 1, total: 1 });
  });

  it('keeps the API available without the optional vault key and refuses preparation before issuance', async () => {
    const profile = await createProfile('Vault key absent');
    const created = await createJob([profile]); expect(created.status).toBe(201);
    const key = process.env.CARD_PRINT_VAULT_KEY;
    try {
      delete process.env.CARD_PRINT_VAULT_KEY;
      const unavailable = await auth().post(`/api/organization/card-print-jobs/${created.body.data.id}/prepare`).send({});
      expect(unavailable.status).toBe(503);
      expect(unavailable.body.error.code).toBe('CARD_PRINT_VAULT_UNAVAILABLE');
      expect(JSON.stringify(unavailable.body)).not.toContain(key);
    } finally {
      process.env.CARD_PRINT_VAULT_KEY = key;
    }
    expect((await testDb.pool.query('SELECT status FROM card_print_jobs WHERE id=$1', [created.body.data.id])).rows[0].status).toBe('DRAFT');
    expect((await testDb.pool.query('SELECT COUNT(*)::int AS count FROM participant_credentials WHERE participant_profile_id=$1', [profile])).rows[0].count).toBe(0);
  });

  it('expires and deletes vault material, and isolates jobs and profiles by tenant under forced RLS', async () => {
    const secondProfile = await createProfile('Grace Hopper');
    const created = await createJob([secondProfile]); expect(created.status, JSON.stringify(created.body)).toBe(201);
    const jobId = created.body.data.id;
    await auth().post(`/api/organization/card-print-jobs/${jobId}/prepare`).send({});
    const beforeExpiryDownload=await auth().get(`/api/organization/card-print-jobs/${jobId}/download`);
    expect(beforeExpiryDownload.status).toBe(200);
    await testDb.pool.query(`UPDATE card_print_jobs SET expires_at=NOW()-INTERVAL '2 seconds' WHERE id=$1`, [jobId]);
    const expired = await auth().get(`/api/organization/card-print-jobs/${jobId}`);
    expect(expired.body.data.status).toBe('EXPIRED');
    const keptIndex=await auth().get(`/api/organization/card-print-history/${jobId}`);
    expect(keptIndex.status).toBe(200);expect(keptIndex.body.data.documents).toHaveLength(1);
    expect((await testDb.pool.query('SELECT COUNT(*)::int AS count FROM card_print_job_vault WHERE job_id=$1', [jobId])).rows[0].count).toBe(0);
    expect((await testDb.pool.query('SELECT action,actor_id FROM card_print_job_history WHERE job_id=$1', [jobId])).rows).toEqual([{ action: 'EXPIRED', actor_id: null }]);
    expect((await auth().get(`/api/organization/card-print-jobs/${jobId}/download`)).status).toBe(410);
    expect((await testDb.pool.query('SELECT COUNT(*)::int AS count FROM participant_credentials WHERE participant_profile_id=$1', [secondProfile])).rows[0].count).toBe(1);

    const orgB = await testDb.pool.query(`INSERT INTO organizations(name,active_plan_id) SELECT 'Print Tenant B',id FROM plans WHERE plan_code='standard' RETURNING id`);
    const identityB = await testDb.pool.query('INSERT INTO participant_identities(created_in_organization_id) VALUES($1) RETURNING id', [orgB.rows[0].id]);
    const profileB = await testDb.pool.query(`INSERT INTO organization_participant_profiles(organization_id,participant_identity_id,full_name)
      VALUES($1,$2,'Tenant B') RETURNING id`, [orgB.rows[0].id, identityB.rows[0].id]);
    expect((await auth().post('/api/organization/card-print-jobs/preflight').send({ profileIds: [profileB.rows[0].id], templateId, templateVersionId: versionId })).status).toBe(404);
    const layoutB = validLayout();
    const templateB = (await testDb.pool.query(`INSERT INTO card_templates(organization_id,name,draft_layout,created_by)
      VALUES($1,'Tenant B card',$2::jsonb,$3) RETURNING id`, [orgB.rows[0].id, JSON.stringify(layoutB), fixtures.admin.id])).rows[0].id;
    const versionB = (await testDb.pool.query(`INSERT INTO card_template_versions(organization_id,template_id,version_number,width_mm,height_mm,orientation,bleed_mm,safe_margin_mm,front_layout,back_layout,created_by)
      VALUES($1,$2,1,85.60,53.98,'LANDSCAPE',0,3,$3::jsonb,$4::jsonb,$5) RETURNING id`, [orgB.rows[0].id, templateB, JSON.stringify(layoutB.front), JSON.stringify(layoutB.back), fixtures.admin.id])).rows[0].id;
    await testDb.pool.query(`UPDATE card_templates SET status='ACTIVE',active_version_id=$1 WHERE id=$2`, [versionB, templateB]);
    const jobB = (await testDb.pool.query(`INSERT INTO card_print_jobs(organization_id,template_id,template_version_id,actor_id,idempotency_key,request_fingerprint)
      VALUES($1,$2,$3,$4,$5,$6) RETURNING id`, [orgB.rows[0].id, templateB, versionB, fixtures.admin.id, crypto.randomUUID(), 'a'.repeat(64)])).rows[0].id;
    await testDb.pool.query(`INSERT INTO card_print_job_items(organization_id,job_id,participant_profile_id,operation,status)
      VALUES($1,$2,$3,'ISSUE','PENDING')`, [orgB.rows[0].id, jobB, profileB.rows[0].id]);
    expect((await auth().get(`/api/organization/card-print-jobs/${jobB}`)).status).toBe(404);
    expect((await auth().get(`/api/organization/card-print-history/${jobB}`)).status).toBe(404);
    expect((await auth().post(`/api/organization/card-print-jobs/${jobB}/prepare`).send({})).status).toBe(404);
    expect((await auth().get(`/api/organization/card-print-jobs/${jobB}/download`)).status).toBe(404);
    expect((await auth().post('/api/organization/card-print-jobs/preflight').send({ profileIds: [profileId], templateId: templateB, templateVersionId: versionB })).status).toBe(404);

    await testDb.pool.query('CREATE ROLE card_print_rls_test NOLOGIN NOSUPERUSER NOBYPASSRLS').catch((error) => { if (error.code !== '42710') throw error; });
    await testDb.pool.query('GRANT USAGE ON SCHEMA public TO card_print_rls_test');
    await testDb.pool.query('GRANT SELECT ON card_print_jobs,card_print_job_items,card_print_job_vault,card_print_job_history,card_templates,card_template_versions,organization_participant_profiles TO card_print_rls_test');
    const role = (await testDb.pool.query(`SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname='card_print_rls_test'`)).rows[0];
    expect(role).toEqual({ rolsuper: false, rolbypassrls: false });
    const client = await db.rawPool.connect();
    try {
      await client.query('BEGIN'); await client.query('SET LOCAL ROLE card_print_rls_test');
      await client.query(`SELECT set_config('app.current_org_id',$1,true),set_config('app.is_superadmin','0',true)`, [organizationId]);
      for (const table of ['card_print_jobs','card_print_job_items','card_print_job_vault','card_print_job_history','card_templates','card_template_versions','organization_participant_profiles']) {
        const rows = await client.query(`SELECT organization_id FROM ${table}`);
        expect(rows.rows.every((row) => row.organization_id === organizationId)).toBe(true);
        expect(rows.rows.some((row) => row.organization_id === orgB.rows[0].id)).toBe(false);
      }
    } finally { await client.query('ROLLBACK'); client.release(); }
  }, 90000);
});
