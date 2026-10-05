import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import './setup.js';
import db from './testDatabase.js';
import helpers from './helpers.js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const workflowService = require('../../src/services/postEventReportWorkflowService.js');
const { prepareDatabase, resetDatabase, seedBaseFixtures } = helpers;
let fixtures;
let databaseReady = false;

beforeAll(() => { prepareDatabase(); databaseReady = true; });
beforeEach(async () => {
  await resetDatabase();
  fixtures = await seedBaseFixtures();
  await db.query("UPDATE system_feature_activation SET activated_at = NOW() - INTERVAL '7 days' WHERE feature_key = 'POST_EVENT_REPORT_AUTO_WORKFLOW'");
});
afterAll(async () => {
  if (!databaseReady) return;
  await resetDatabase();
  await db.pool.end();
});

describe('post-event report event-date reconciliation', () => {
  it('recovers an active event that ended 48 hours ago and ignores a future active event', async () => {
    const endedAt = new Date(Date.now() - 48 * 60 * 60 * 1000);
    const startedAt = new Date(endedAt.getTime() - 60 * 60 * 1000);
    await db.query(
      'UPDATE events_base SET status = \'active\', start_date = $1, end_date = $2 WHERE id = $3',
      [startedAt.toISOString(), endedAt.toISOString(), fixtures.paidEvent.id],
    );

    const created = await workflowService.ensureFinishedWorkflows({ limit: 100 });
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ eventId: fixtures.paidEvent.id, status: 'PENDING' });
    expect(new Date(created[0].eventFinishedAt).toISOString()).toBe(endedAt.toISOString());

    const duplicateScan = await workflowService.ensureFinishedWorkflows({ limit: 100 });
    expect(duplicateScan).toHaveLength(0);
    const persisted = await db.query('SELECT id, status FROM post_event_report_workflows WHERE event_id = $1', [fixtures.paidEvent.id]);
    expect(persisted.rows).toHaveLength(1);
    expect(persisted.rows[0].status).toBe('PENDING');
    const future = await db.query('SELECT id FROM post_event_report_workflows WHERE event_id = $1', [fixtures.freeEvent.id]);
    expect(future.rows).toHaveLength(0);
  });
});
