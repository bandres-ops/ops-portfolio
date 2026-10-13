import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import db from '../../src/config/database.js';
import helpers from './helpers.js';
import testDb from './testDatabase.js';
import cardTemplateService from '../../src/services/cardTemplateService.js';

const PASSWORD = 'Password123!';
const validLayout = () => ({
  width_mm: 85.6, height_mm: 53.98, orientation: 'LANDSCAPE', bleed_mm: 1, safe_margin_mm: 3,
  front: { background: { color: '#ffffff' }, elements: [{ id: crypto.randomUUID(), type: 'DYNAMIC_TEXT', x_mm: 4, y_mm: 5, width_mm: 40, height_mm: 8, rotation_deg: 0, z_index: 1, visible: true, style: { font_family: 'INTER', font_size_mm: 4, font_weight: '600', align: 'start', color: '#17202a', line_height: 1.2 }, data: { field: 'participant.full_name' } }, { id: crypto.randomUUID(), type: 'QR', x_mm: 55, y_mm: 14, width_mm: 25, height_mm: 25, rotation_deg: 0, z_index: 2, visible: true, style: {}, data: { field: 'credential.qr' } }] },
  back: null,
});

describe('organization card templates', () => {
  let fixtures; let token; let organizationId;
  const auth = () => ({ get: (url) => request(app).get(url).set('Authorization', `Bearer ${token}`), post: (url) => request(app).post(url).set('Authorization', `Bearer ${token}`), patch: (url) => request(app).patch(url).set('Authorization', `Bearer ${token}`) });
  beforeAll(async () => {
    helpers.prepareDatabase(); await helpers.resetDatabase(); fixtures = await helpers.seedBaseFixtures(); organizationId = fixtures.admin.organization_id;
    const response = await request(app).post('/api/auth/login').send({ email: fixtures.admin.email, password: PASSWORD }); token = response.body.data.accessToken;
  });
  afterAll(async () => { await helpers.resetDatabase(); await db.pool.end(); });

  it('creates, validates, saves a draft, publishes immutable versions and archives without deleting them', async () => {
    const created = await auth().post('/api/organization/card-templates').send({ name: 'Principal', layout: validLayout() });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const id = created.body.data.id;
    const invalid = validLayout(); invalid.front.elements[1].width_mm = 24;
    expect((await auth().patch(`/api/organization/card-templates/${id}`).send({ layout: invalid })).status).toBe(400);
    const extraField = validLayout(); extraField.front.elements[0].data.field = 'participant.email';
    expect((await auth().patch(`/api/organization/card-templates/${id}`).send({ layout: extraField })).status).toBe(400);
    const saved = await auth().patch(`/api/organization/card-templates/${id}`).send({ name: 'Principal editado', layout: validLayout() });
    expect(saved.status).toBe(200);
    const published = await auth().post(`/api/organization/card-templates/${id}/publish`).send({});
    expect(published.status).toBe(200); expect(published.body.data.version_number).toBe(1);
    const active = await auth().get('/api/organization/card-templates/active');
    expect(active.status).toBe(200); expect(active.body.data.id).toBe(published.body.data.id);
    expect(JSON.stringify(active.body)).not.toMatch(/qrPayload|token_hash|idk:p1/i);
    const v1 = await auth().get(`/api/organization/card-templates/${id}/versions/${published.body.data.id}`);
    expect(v1.status).toBe(200); expect(v1.body.data.width_mm).toBe('85.60');
    const changed = validLayout(); changed.front.background.color = '#f0f0f0';
    await auth().patch(`/api/organization/card-templates/${id}`).send({ layout: changed });
    const stillV1 = await auth().get(`/api/organization/card-templates/${id}/versions/${published.body.data.id}`);
    expect(stillV1.body.data.front_layout.background.color).toBe('#ffffff');
    const concurrent = await Promise.all([auth().post(`/api/organization/card-templates/${id}/publish`).send({}), auth().post(`/api/organization/card-templates/${id}/publish`).send({})]);
    expect(concurrent.map((r) => r.body.data.version_number).sort()).toEqual([2, 3]);
    const versions = await auth().get(`/api/organization/card-templates/${id}/versions`);
    expect(versions.body.data.versions.map((v) => v.version_number).sort()).toEqual([1, 2, 3]);
    const directMutation = await db.withTenantTransaction(organizationId, (client) => client.query(`UPDATE card_template_versions SET front_layout='{}' WHERE id=$1`, [published.body.data.id])).then(() => null, (error) => error);
    expect(directMutation?.message).toContain('immutable');
    expect((await auth().post(`/api/organization/card-templates/${id}/archive`).send({})).status).toBe(200);
    expect((await auth().get(`/api/organization/card-templates/${id}/versions`)).body.data.versions).toHaveLength(3);
  });

  it('isolates templates and versions by tenant and enforces RLS for a non-bypass role', async () => {
    const orgB = await testDb.pool.query(`INSERT INTO organizations(name,active_plan_id) SELECT 'Template Tenant B',id FROM plans WHERE plan_code='standard' RETURNING id`);
    const bId = orgB.rows[0].id;
    const templateB = await db.withTenantTransaction(bId, async (client) => {
      const template = await cardTemplateService.create({ client, organizationId: bId, actor: { id: fixtures.admin.id, role: 'admin' }, name: 'Tenant B', layout: validLayout() });
      const version = await cardTemplateService.publish({ client, organizationId: bId, actor: { id: fixtures.admin.id, role: 'admin' }, templateId: template.id });
      return { ...template, version };
    });
    expect((await auth().get(`/api/organization/card-templates/${templateB.id}`)).status).toBe(404);
    expect((await auth().get(`/api/organization/card-templates/${templateB.id}/versions/${templateB.version.id}`)).status).toBe(404);
    expect((await auth().patch(`/api/organization/card-templates/${templateB.id}`).send({ layout: validLayout() })).status).toBe(404);
    expect((await auth().post(`/api/organization/card-templates/${templateB.id}/publish`).send({})).status).toBe(404);
    await testDb.pool.query('CREATE ROLE card_templates_rls_test NOLOGIN NOSUPERUSER NOBYPASSRLS').catch((error) => { if (error.code !== '42710') throw error; });
    await testDb.pool.query('GRANT USAGE ON SCHEMA public TO card_templates_rls_test');
    await testDb.pool.query('GRANT SELECT ON card_templates,card_template_versions TO card_templates_rls_test');
    const role = (await testDb.pool.query(`SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname='card_templates_rls_test'`)).rows[0];
    expect(role).toEqual({ rolsuper: false, rolbypassrls: false });
    const client = await db.rawPool.connect();
    try {
      await client.query('BEGIN'); await client.query('SET LOCAL ROLE card_templates_rls_test');
      await client.query(`SELECT set_config('app.current_org_id',$1,true),set_config('app.is_superadmin','0',true)`, [organizationId]);
      const rows = await client.query('SELECT organization_id FROM card_templates');
      const versions = await client.query('SELECT organization_id FROM card_template_versions');
      expect(rows.rows.every((row) => row.organization_id === organizationId)).toBe(true);
      expect(rows.rows.some((row) => row.organization_id === bId)).toBe(false);
      expect(versions.rows.every((row) => row.organization_id === organizationId)).toBe(true);
      expect(versions.rows.some((row) => row.organization_id === bId)).toBe(false);
    } finally { await client.query('ROLLBACK'); client.release(); }
  });

  it('does not create credentials as a side effect of template creation, editing, or preview data', async () => {
    const before = await testDb.pool.query('SELECT COUNT(*)::int AS count FROM participant_credentials');
    const response = await auth().post('/api/organization/card-templates').send({ name: 'Preview only', layout: validLayout() });
    expect(response.status).toBe(201);
    const after = await testDb.pool.query('SELECT COUNT(*)::int AS count FROM participant_credentials');
    expect(after.rows[0].count).toBe(before.rows[0].count);
    expect(JSON.stringify(response.body)).not.toMatch(/qrPayload|token_hash|p1/);
  });
});
