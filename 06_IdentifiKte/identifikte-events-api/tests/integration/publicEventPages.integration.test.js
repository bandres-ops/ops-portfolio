import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import app from '../../src/app.js';
import db from '../../src/config/database.js';
import helpers from './helpers.js';
import testDb from './testDatabase.js';

const require = createRequire(import.meta.url);
const axios = require('axios');
const sharp = require('sharp');
const { prepareDatabase, resetDatabase, seedBaseFixtures } = helpers;
const password = 'Password123!';

describe('public event page snapshots', () => {
  let fixtures;
  let token;
  let eventId;
  let organizationId;
  const adminPath = () => `/api/events/${eventId}/public-page`;
  const auth = () => ({ Authorization: `Bearer ${token}` });
  const content = () => ({
    publicDescription: 'Recorrido público', publicLocation: 'Plaza de salida', coverImage: '',
    coverPosition: { x: 38, y: 64 },
    schedule: [{ label: 'Salida', time: '06:00', description: 'Presentarse con anticipación' }],
    route: null,
    points: [
      { id: 'visible-point', name: 'Hidratación', type: 'hydration', lat: -34.6, lng: -58.5, visible: true, displayOrder: 1 },
      { id: 'hidden-point', name: 'Puesto interno', type: 'other', lat: -34.7, lng: -58.4, visible: false, displayOrder: 2 },
    ],
    contacts: [
      { id: 'org-contact', label: 'Emergencias', type: 'emergency', phone: '+54 11 5555-1212', visible: true },
      { id: 'hidden-contact', label: 'Contacto interno', type: 'other', phone: '+54 11 5555-9999', visible: false },
    ],
    announcements: [
      { id: 'draft-notice', title: 'Borrador', message: 'No publicar todavía', status: 'DRAFT' },
      { id: 'public-notice', title: 'Horario', message: 'La salida se mantiene a las 6.', status: 'PUBLISHED' },
      { id: 'expired-notice', title: 'Viejo', message: 'Aviso vencido', status: 'PUBLISHED', expiresAt: '2020-01-01T00:00:00.000Z' },
    ],
  });

  beforeAll(() => prepareDatabase());
  beforeEach(async () => {
    await resetDatabase();
    fixtures = await seedBaseFixtures();
    eventId = fixtures.paidEvent.id;
    organizationId = fixtures.admin.organization_id;
    const login = await request(app).post('/api/auth/login').send({ email: fixtures.admin.email, password });
    token = login.body.data.accessToken;
  });
  afterAll(async () => { await resetDatabase(); await db.pool.end(); });

  it('keeps existing events unpublished and hides their page until publish', async () => {
    expect((await request(app).get(`/api/public/event-pages/${fixtures.paidEvent.slug}`)).status).toBe(404);
    const unknown = await request(app).get('/api/public/event-pages/no-such-event-page');
    expect(unknown.status).toBe(404);
    expect(unknown.body.error).toMatchObject({ code: 'NOT_FOUND', message: 'Página del evento no encontrada.' });
    expect((await request(app).get(`/api/public/events/${fixtures.paidEvent.slug}`)).status).toBe(200);
    expect((await request(app).post(`/api/public/events/${fixtures.paidEvent.slug}/registrations`).send({})).status).not.toBe(404);
  });

  it('uploads a validated cover, records it as a public asset and returns a readable URL', async () => {
    const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#15a4af' } }).png().toBuffer();
    const upload = await request(app)
      .post(`${adminPath()}/upload-cover`)
      .set(auth())
      .attach('file', png, { filename: 'cover.png', contentType: 'image/png' });

    expect(upload.status).toBe(200);
    const uploadUrl = new URL(upload.body.data.url, 'http://localhost');
    expect(uploadUrl.pathname).toMatch(/^\/uploads\/file-/);
    const key = `uploads/${uploadUrl.pathname.replace(/^\/uploads\//, '')}`;
    const metadata = await testDb.pool.query(
      'SELECT classification, event_id, organization_id FROM stored_files WHERE object_key=$1', [key]
    );
    expect(metadata.rows).toEqual([{ classification: 'PUBLIC_ASSET', event_id: eventId, organization_id: organizationId }]);
    await request(app).get(uploadUrl.pathname).expect(200);
  });

  it('includes the configured event dates in the admin settings response', async () => {
    const response = await request(app).get(`/api/events/${eventId}/settings`).set(auth()).expect(200);
    expect(new Date(response.body.data.event.start_date).getTime()).toBeGreaterThan(0);
    expect(new Date(response.body.data.event.end_date).getTime()).toBeGreaterThan(new Date(response.body.data.event.start_date).getTime());
  });

  it('publishes a privacy-minimal snapshot, keeps later edits in draft, republishes and unpublishes without losing draft or last published snapshot', async () => {
    const initial = await request(app).get(adminPath()).set(auth());
    expect(initial.body.data.isPublished).toBe(false);
    expect((await request(app).get(`/api/public/event-pages/${fixtures.paidEvent.slug}`)).status).toBe(404);

    expect((await request(app).patch(adminPath()).set(auth()).send({ content: content() })).status).toBe(200);
    expect((await request(app).get(adminPath()).set(auth())).body.data.draft.publicDescription).toBe('Recorrido público');
    expect((await request(app).post(`${adminPath()}/publish`).set(auth()).send({})).status).toBe(200);
    const first = await request(app).get(`/api/public/event-pages/${fixtures.paidEvent.slug}`);
    expect(first.status).toBe(200);
    expect(first.headers['cache-control']).toBe('no-store');
    expect(first.body.data.event).toMatchObject({ name: 'Paid Event', description: 'Recorrido público', location: 'Plaza de salida' });
    expect(first.body.data.schedule).toHaveLength(1);
    expect(first.body.data.points.map((point) => point.id)).toEqual(['visible-point']);
    expect(first.body.data.contacts).toHaveLength(1);
    expect(first.body.data.contacts[0].phone).toBe('+54 11 5555-1212');
    expect(first.body.data.announcements.map((notice) => notice.id)).toEqual(['public-notice']);
    expect(first.body.data.announcements[0]).not.toHaveProperty('createdBy');
    const publishedSnapshot = (await testDb.pool.query('SELECT published_snapshot FROM public_event_pages WHERE event_id=$1', [eventId])).rows[0].published_snapshot;
    const poisonedSnapshot = { ...publishedSnapshot, settings: { stripe_secret: 'must-not-leak' }, organization: { billingEmail: 'private-org@example.invalid' },
      registration: { registration_id: 'private-registration-id', payment_status: 'paid' }, attendee: { email: 'participant@example.invalid', phone: 'participant-phone',
        emergency_contact_phone: 'personal-emergency-phone', medical: 'private-medical', additional_data: { note: 'private-data' }, participant_profile_id: 'private-profile-id' },
      qr_code: 'private-qr', p1: 'private-p1-token', token_hash: 'private-token-hash', staff: { email: 'staff@example.invalid' } };
    await testDb.pool.query('UPDATE public_event_pages SET published_snapshot=$1::jsonb WHERE event_id=$2', [JSON.stringify(poisonedSnapshot), eventId]);
    const publicDto = (await request(app).get(`/api/public/event-pages/${fixtures.paidEvent.slug}`)).body.data;
    expect(Object.keys(publicDto).sort()).toEqual(['announcements', 'contacts', 'event', 'points', 'publication', 'route', 'schedule']);
    expect(Object.keys(publicDto.event).sort()).toEqual(['coverImage', 'coverPosition', 'currency', 'description', 'endDate', 'hasAddons', 'location', 'name', 'organizationName', 'price', 'showEndDate', 'startDate', 'ticketTypes']);
    expect(publicDto.event.coverPosition).toEqual({ x: 38, y: 64 });
    const serialized = JSON.stringify(publicDto);
    for (const blocked of ['settings', 'stripe_secret', 'billingEmail', 'registration_id', 'payment_status', 'participant_profile_id',
      'participant@example.invalid', 'participant-phone', 'personal-emergency-phone', 'private-medical', 'additional_data', 'private-data',
      'qr_code', 'private-qr', 'private-p1-token', 'private-token-hash', 'staff@example.invalid']) expect(serialized).not.toContain(blocked);
    const renamed = (await testDb.pool.query("UPDATE events_base SET name='Renamed Event' WHERE id=$1 RETURNING slug", [eventId])).rows[0];
    expect(renamed.slug).toBe(fixtures.paidEvent.slug);
    expect((await request(app).get(`/api/public/event-pages/${fixtures.paidEvent.slug}`)).status).toBe(200);

    const changed = content(); changed.publicDescription = 'Cambio aún no publicado';
    await request(app).patch(adminPath()).set(auth()).send({ content: changed }).expect(200);
    expect((await request(app).get(`/api/public/event-pages/${fixtures.paidEvent.slug}`)).body.data.event.description).toBe('Recorrido público');
    await request(app).post(`${adminPath()}/publish`).set(auth()).send({}).expect(200);
    expect((await request(app).get(`/api/public/event-pages/${fixtures.paidEvent.slug}`)).body.data.event.description).toBe('Cambio aún no publicado');
    await request(app).post(`${adminPath()}/unpublish`).set(auth()).send({}).expect(200);
    expect((await request(app).get(`/api/public/event-pages/${fixtures.paidEvent.slug}`)).status).toBe(404);
    const unpublished = (await request(app).get(adminPath()).set(auth())).body.data;
    expect(unpublished.isPublished).toBe(false);
    expect(unpublished.draft.publicDescription).toBe('Cambio aún no publicado');
    expect(unpublished.publishedSnapshot.event.description).toBe('Cambio aún no publicado');
    await testDb.pool.query("UPDATE events_base SET status='finished' WHERE id=$1", [eventId]);
    await request(app).post(`${adminPath()}/publish`).set(auth()).send({}).expect(200);
    expect((await request(app).get(`/api/public/event-pages/${fixtures.paidEvent.slug}`)).status).toBe(200);
  });

  it('rejects private/unknown fields, invalid data and attempts to edit route geometry directly', async () => {
    await request(app).patch(adminPath()).set(auth()).send({ content: { ...content(), emergency_contact_phone: 'private' } }).expect(400);
    await request(app).patch(adminPath()).set(auth()).send({ content: { ...content(), contacts: [{ label: 'Call', type: 'emergency', phone: 'javascript:alert(1)' }] } }).expect(400);
    const geometry = { type: 'LineString', coordinates: [[-58, -34], [-57, -35]] };
    const withGeometry = content(); withGeometry.route = { origin: 'A', destination: 'B', geometry, waypoints: [] };
    await request(app).patch(adminPath()).set(auth()).send({ content: withGeometry }).expect(400);
  });

  it('calculates a draft route with OSRM without changing the published route', async () => {
    process.env.ROUTING_PROVIDER = 'osrm'; process.env.ROUTING_PROVIDER_URL = 'https://routing.example.test';
    const axiosSpy = vi.spyOn(axios, 'get')
      .mockResolvedValueOnce({ status: 200, data: { code: 'Ok', routes: [{
        geometry: { type: 'LineString', coordinates: [[-58.5, -34.6], [-58.4, -34.7]] }, distance: 12500, duration: 7200,
      }] } })
      .mockResolvedValueOnce({ status: 200, data: { code: 'Ok', routes: [{
        geometry: { type: 'LineString', coordinates: [[-58.5, -34.6], [-58.3, -34.8]] }, distance: 15000, duration: 8500,
      }] } });
    try {
      const base = content(); await request(app).patch(adminPath()).set(auth()).send({ content: base }).expect(200);
      await request(app).post(`${adminPath()}/publish`).set(auth()).send({}).expect(200);
      const routeInput = { origin: 'Liniers', destination: 'Luján', originPoint: { name: 'Liniers', lat: -34.6, lng: -58.5 },
        destinationPoint: { name: 'Luján', lat: -34.7, lng: -58.4 }, waypoints: [] };
      await request(app).post(`${adminPath()}/route/calculate`).set(auth()).send({ route: routeInput }).expect(200);
      expect((await request(app).get(`/api/public/event-pages/${fixtures.paidEvent.slug}`)).body.data.route).toBeNull();
      await request(app).post(`${adminPath()}/publish`).set(auth()).send({}).expect(200);
      const firstPublishedRoute = (await request(app).get(`/api/public/event-pages/${fixtures.paidEvent.slug}`)).body.data.route;
      expect(firstPublishedRoute).toMatchObject({ origin: 'Liniers', destination: 'Luján', distanceMeters: 12500, provider: 'osrm', geometry: { coordinates: [[-58.5, -34.6], [-58.4, -34.7]] } });
      await request(app).post(`${adminPath()}/route/calculate`).set(auth()).send({ route: routeInput }).expect(200);
      expect((await request(app).get(`/api/public/event-pages/${fixtures.paidEvent.slug}`)).body.data.route).toEqual(firstPublishedRoute);
      await request(app).post(`${adminPath()}/publish`).set(auth()).send({}).expect(200);
      expect((await request(app).get(`/api/public/event-pages/${fixtures.paidEvent.slug}`)).body.data.route.distanceMeters).toBe(15000);
      expect(axiosSpy).toHaveBeenCalledTimes(2);
      const checkpointTable = await testDb.pool.query("SELECT to_regclass('public.route_checkpoints') AS name");
      expect(checkpointTable.rows[0].name).toBe('route_checkpoints');
      const checkpointForeignKeys = await testDb.pool.query(`SELECT conname FROM pg_constraint
        WHERE conrelid='public.public_event_pages'::regclass AND confrelid='public.route_checkpoints'::regclass`);
      expect(checkpointForeignKeys.rows).toHaveLength(0);
    } finally { axiosSpy.mockRestore(); delete process.env.ROUTING_PROVIDER_URL; }
  });

  it('serializes concurrent draft saves and publication into a complete snapshot', async () => {
    const first = content(); first.publicDescription = 'Snapshot A'; first.schedule[0].label = 'Evento A';
    const second = content(); second.publicDescription = 'Snapshot B'; second.schedule[0].label = 'Evento B';
    await request(app).patch(adminPath()).set(auth()).send({ content: first }).expect(200);
    const [saveResponse, publishResponse] = await Promise.all([
      request(app).patch(adminPath()).set(auth()).send({ content: second }),
      request(app).post(`${adminPath()}/publish`).set(auth()).send({}),
    ]);
    expect(saveResponse.status).toBe(200);
    expect(publishResponse.status).toBe(200);
    const snapshot = (await request(app).get(`/api/public/event-pages/${fixtures.paidEvent.slug}`)).body.data;
    expect([["Snapshot A", "Evento A"], ["Snapshot B", "Evento B"]]).toContainEqual([snapshot.event.description, snapshot.schedule[0].label]);
    const simultaneousPublishes = await Promise.all([
      request(app).post(`${adminPath()}/publish`).set(auth()).send({}),
      request(app).post(`${adminPath()}/publish`).set(auth()).send({}),
    ]);
    expect(simultaneousPublishes.map((response) => response.status)).toEqual([200, 200]);
    const publishedState = (await request(app).get(adminPath()).set(auth())).body.data;
    const finalSnapshot = (await request(app).get(`/api/public/event-pages/${fixtures.paidEvent.slug}`)).body.data;
    expect(publishedState.publishedRevision).toBe(publishedState.draftRevision);
    expect([["Snapshot A", "Evento A"], ["Snapshot B", "Evento B"]]).toContainEqual([finalSnapshot.event.description, finalSnapshot.schedule[0].label]);
  });

  it('enforces page tenant RLS for a non-superuser role', async () => {
    const page = content();
    await request(app).patch(adminPath()).set(auth()).send({ content: page }).expect(200);
    const organizationB = (await testDb.pool.query(`INSERT INTO organizations (name,active_plan_id)
      SELECT 'Second Tenant Test',id FROM plans WHERE plan_code='standard' RETURNING id`)).rows[0].id;
    const eventB = await helpers.createEvent({ superadminId: fixtures.superadmin.id, adminId: fixtures.admin.id,
      organizationId: organizationB, name: 'Second Tenant Event', slug: 'second-tenant-event', price: 0 });
    await testDb.pool.query(`INSERT INTO public_event_pages (organization_id,event_id,created_by,updated_by)
      VALUES ($1,$2,$3,$3)`, [organizationB, eventB.id, fixtures.admin.id]);
    await testDb.pool.query(`UPDATE public_event_pages SET published_snapshot=$1::jsonb,is_published=TRUE,published_at=NOW() WHERE event_id=$2`, [JSON.stringify({ event: { name: 'Public B' }, schedule: [], route: null, points: [], contacts: [], announcements: [] }), eventB.id]);
    const pageId = (await testDb.pool.query('SELECT id FROM public_event_pages WHERE event_id=$1', [eventB.id])).rows[0].id;
    const draftEventB = await helpers.createEvent({ superadminId: fixtures.superadmin.id, adminId: fixtures.admin.id,
      organizationId: organizationB, name: 'Draft Page Tenant Event', slug: 'draft-page-tenant-event', price: 0 });
    const draftPageId = (await testDb.pool.query(`INSERT INTO public_event_pages (organization_id,event_id,created_by,updated_by)
      VALUES ($1,$2,$3,$3) RETURNING id`, [organizationB, draftEventB.id, fixtures.admin.id])).rows[0].id;
    await testDb.rawPool.query(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='public_page_rls_test') THEN CREATE ROLE public_page_rls_test NOLOGIN NOSUPERUSER NOBYPASSRLS; END IF; END $$`);
    await testDb.rawPool.query('GRANT USAGE ON SCHEMA public TO public_page_rls_test');
    await testDb.rawPool.query('GRANT SELECT ON public_event_pages TO public_page_rls_test');
    const role = (await testDb.rawPool.query(`SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname='public_page_rls_test'`)).rows[0];
    expect(role).toEqual({ rolsuper: false, rolbypassrls: false });
    const client = await testDb.rawPool.connect();
    try {
      await client.query('BEGIN'); await client.query('SET ROLE public_page_rls_test');
      await client.query("SELECT set_config('app.current_org_id',$1,true)", [organizationId]);
      const result = await client.query('SELECT id FROM public_event_pages WHERE id=$1', [pageId]);
      expect(result.rows).toHaveLength(0);
      await client.query("SELECT set_config('app.current_org_id','',true)");
      const publicResult = await client.query('SELECT id FROM public_event_pages WHERE id=$1', [pageId]);
      expect(publicResult.rows).toHaveLength(1);
      const publicDraftResult = await client.query('SELECT id FROM public_event_pages WHERE id=$1', [draftPageId]);
      expect(publicDraftResult.rows).toHaveLength(0);
      await client.query('ROLLBACK');
    } finally {
      await client.query('RESET ROLE');
      client.release();
    }
    await request(app).patch(`/api/events/${eventB.id}/public-page`).set(auth()).send({ content: page }).expect(403);
    await request(app).post(`/api/events/${eventB.id}/public-page/publish`).set(auth()).send({}).expect(403);
    await request(app).post(`/api/events/${eventB.id}/public-page/unpublish`).set(auth()).send({}).expect(403);
  });
});

