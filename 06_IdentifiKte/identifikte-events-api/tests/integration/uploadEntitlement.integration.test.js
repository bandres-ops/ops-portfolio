import request from 'supertest';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import './setup.js';
import app from '../../src/app.js';
import db from './testDatabase.js';
import helpers from './helpers.js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const StorageFactory = require('../../src/services/storage/StorageFactory.js');
const { prepareDatabase, resetDatabase, seedBaseFixtures } = helpers;
let fixtures;
let databaseReady = false;

beforeAll(() => { prepareDatabase(); databaseReady = true; });
beforeEach(async () => {
  await resetDatabase();
  fixtures = await seedBaseFixtures();
  vi.restoreAllMocks();
  StorageFactory.reset();
});
afterAll(async () => {
  if (!databaseReady) return;
  await resetDatabase();
  await db.pool.end();
  StorageFactory.reset();
});

describe('public upload entitlement ordering', () => {
  it('rejects a plan without FILE_UPLOADS before local or remote persistence', async () => {
    const remote = { upload: vi.fn(), delete: vi.fn() };
    StorageFactory.setInstance(remote);
    const uploadSpy = vi.spyOn(require('../../src/services/storage/StorageLocalAdapter.js').prototype, 'upload');
    const image = await sharp({ create: { width: 1, height: 1, channels: 3, background: '#123456' } }).png().toBuffer();

    const response = await request(app)
      .post(`/api/public/events/${fixtures.freeEvent.slug}/upload`)
      .attach('file', image, { filename: 'fixture.png', contentType: 'image/png' });

    expect(response.status).toBe(403);
    expect(remote.upload).not.toHaveBeenCalled();
    expect(uploadSpy).not.toHaveBeenCalled();
    const files = await db.query('SELECT id FROM stored_files');
    expect(files.rows).toHaveLength(0);
  });

  it('continues with a valid upload when the organization has FILE_UPLOADS', async () => {
    await db.query("UPDATE organizations SET active_plan_id = (SELECT id FROM plans WHERE plan_code = 'pro') WHERE id = $1", [fixtures.freeEvent.organization_id]);
    await db.query(`INSERT INTO subscriptions (organization_id, plan_id, status, current_period_start, current_period_end)
      SELECT $1, id, 'active', NOW() - INTERVAL '1 day', NOW() + INTERVAL '1 month'
      FROM plans WHERE plan_code = 'pro'`, [fixtures.freeEvent.organization_id]);
    StorageFactory.reset();
    const image = await sharp({ create: { width: 1, height: 1, channels: 3, background: '#123456' } }).png().toBuffer();

    const response = await request(app)
      .post(`/api/public/events/${fixtures.freeEvent.slug}/upload`)
      .attach('file', image, { filename: 'fixture.png', contentType: 'image/png' });

    expect(response.status).toBe(200);
    const files = await db.query('SELECT id, classification FROM stored_files WHERE event_id = $1', [fixtures.freeEvent.id]);
    expect(files.rows).toHaveLength(1);
    expect(files.rows[0].classification).toBe('SENSITIVE_PRIVATE');
  });
});
