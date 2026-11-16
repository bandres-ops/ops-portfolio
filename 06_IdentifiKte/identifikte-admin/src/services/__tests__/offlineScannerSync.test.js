// Real SQLite on disk behind the Capacitor bridge: restarting closes the handle,
// resets application modules and reopens the same database file.
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ db: null, file: '', post: vi.fn(), failSettlement: false }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('../api', () => ({ default: { post: state.post } }));
vi.mock('@capacitor-community/sqlite', () => ({
  CapacitorSQLite: {},
  SQLiteConnection: class {
    async isInConfigEncryption() { return { result: true }; }
    async isSecretStored() { return { result: true }; }
    async checkConnectionsConsistency() { return { result: false }; }
    async isConnection() { return { result: false }; }
    async createConnection() {
      return {
        async open() { state.db ||= new DatabaseSync(state.file); },
        async execute(sql) { state.db.exec(sql); },
        async query(sql, values = []) { return { values: state.db.prepare(sql).all(...values) }; },
        async run(sql, values = []) {
          if (state.failSettlement && sql.startsWith('UPDATE offline_scan_queue')) throw new Error('Synthetic local write failure');
          return state.db.prepare(sql).run(...values);
        },
        async executeSet(rows) { for (const row of rows) state.db.prepare(row.statement).run(...row.values); },
        async beginTransaction() { state.db.exec('BEGIN'); },
        async commitTransaction() { state.db.exec('COMMIT'); },
        async rollbackTransaction() { state.db.exec('ROLLBACK'); },
      };
    }
  },
}));
let directory, store, worker;
const scope = { organizationId: 'organization-1', userId: 'staff-1', eventId: 'event-1' };
const success = { status: 200, data: { success: true, data: { status: 'valid', registration: { id: 'registration-1' } } } };
const failure = (status, code = 'INTERNAL_SERVER_ERROR') => ({ response: { status, data: { success: false, error: { code, message: 'Synthetic scan response' } } } });
async function restart() {
  state.db?.close(); state.db = null;
  vi.resetModules();
  store = await import('../offlineScannerStore');
  worker = await import('../offlineScannerSync');
}
async function enqueue(code = 'idk:v1:test') {
  await store.replaceOfflineScannerCache(scope, [{ code, registrationId: 'registration-1', fullName: 'Synthetic Participant', checkedIn: false }]);
  expect((await store.validateOfflineScan(scope, code)).status).toBe('connection_required');
  // Recreate a pending receipt left by an earlier client; new offline entries are disabled.
  const id = randomUUID(); const scannedAt = new Date().toISOString();
  state.db.prepare('INSERT INTO offline_scan_queue(id,event_id,code,scanned_at,created_at) VALUES(?,?,?,?,?)').run(id, scope.eventId, code, scannedAt, scannedAt);
  return { id, scannedAt };
}
beforeEach(async () => {
  directory = mkdtempSync(join(tmpdir(), 'identifikte-f04-'));
  state.file = join(directory, 'scanner.sqlite'); state.post.mockReset(); state.failSettlement = false;
  await restart();
});
afterEach(() => { state.db?.close(); state.db = null; rmSync(directory, { recursive: true, force: true }); });
describe('durable offline scan retries', () => {
  it.each([500, 502, 503, 504, 408, 425, 429, 401, 403])('retains HTTP %s across restart and resends the original idempotency key', async (status) => {
    const scan = await enqueue();
    state.post.mockRejectedValueOnce(failure(status));
    await worker.syncPendingOfflineScans(scope);
    expect((await store.getOfflineScannerStatus(scope)).pending).toBe(1);
    await restart();
    expect(await store.getPendingOfflineScans(scope)).toEqual([expect.objectContaining({ id: scan.id, scanned_at: scan.scannedAt })]);
    state.post.mockResolvedValueOnce(success);
    await worker.syncPendingOfflineScans(scope);
    const originalRequest = state.post.mock.calls[0];
    expect(state.post.mock.calls[1]).toEqual(originalRequest);
    expect(originalRequest[1]).toMatchObject({ clientScanId: scan.id, offlineScannedAt: scan.scannedAt });
    await restart();
    expect(await store.getPendingOfflineScans(scope)).toEqual([]);
    expect(state.db.prepare('SELECT sync_status FROM offline_scan_queue').get().sync_status).toBe('synced');
  });
  it('retains a network failure and stops the ordered pass without consuming later scans', async () => {
    await enqueue('idk:v1:first'); await enqueue('idk:v1:second');
    state.post.mockRejectedValue(new Error('network unavailable'));
    await worker.syncPendingOfflineScans(scope);
    expect(state.post).toHaveBeenCalledTimes(1);
    await restart();
    expect(await store.getPendingOfflineScans(scope)).toHaveLength(2);
  });
  it.each(['invalid', 'unpaid', 'already_used', 'no_registration', 'kit_only'])('stores the explicit terminal outcome %s across restart', async (status) => {
    await enqueue();
    state.post.mockResolvedValue({ status: 200, data: { success: true, data: { status } } });
    await worker.syncPendingOfflineScans(scope); await restart();
    expect(await store.getPendingOfflineScans(scope)).toEqual([]);
    expect(state.db.prepare('SELECT sync_status, sync_message FROM offline_scan_queue').get()).toMatchObject({ sync_status: 'conflict', sync_message: `Resolución del servidor: ${status}` });
    await worker.syncPendingOfflineScans(scope);
    expect(state.post).toHaveBeenCalledTimes(1);
  });
  it.each(['INVALID_QR_FORMAT', 'INVALID_QR_PAYLOAD', 'INVALID_OFFLINE_SCAN_TIME'])('settles the explicit permanent request rejection %s', async (code) => {
    await enqueue(); state.post.mockRejectedValue(failure(400, code));
    await worker.syncPendingOfflineScans(scope); await restart();
    expect(await store.getPendingOfflineScans(scope)).toEqual([]);
    expect(state.db.prepare('SELECT sync_status FROM offline_scan_queue').get().sync_status).toBe('conflict');
  });
  it.each([
    { status: 200, data: {} },
    { status: 200, data: { success: false, data: { status: 'valid', registration: { id: 'x' } } } },
    { status: 200, data: { success: true, data: { status: 'valid' } } },
    { status: 200, data: { success: true, data: { status: 'unexpected' } } },
    failure(400, 'MISSING_QR_SECRET').response,
    failure(404, 'NOT_FOUND').response,
    failure(409, 'CONFLICT').response,
    failure(500, 'INVALID_QR_PAYLOAD').response,
  ])('keeps ambiguous or recoverable response %# pending', async (response) => {
    const scan = await enqueue(); state.post.mockResolvedValue(response);
    await worker.syncPendingOfflineScans(scope); await restart();
    expect(await store.getPendingOfflineScans(scope)).toEqual([expect.objectContaining({ id: scan.id })]);
  });
  it('replays safely after a received success cannot be persisted locally', async () => {
    const scan = await enqueue(); state.post.mockResolvedValue(success); state.failSettlement = true;
    await expect(worker.syncPendingOfflineScans(scope)).rejects.toThrow('Synthetic local write failure');
    await restart(); state.failSettlement = false;
    expect(await store.getPendingOfflineScans(scope)).toHaveLength(1);
    state.post.mockResolvedValue({ ...success, data: { success: true, data: { ...success.data.data, idempotent: true } } });
    await worker.syncPendingOfflineScans(scope);
    expect(state.post.mock.calls.map(([, body]) => body.clientScanId)).toEqual([scan.id, scan.id]);
    expect(await store.getPendingOfflineScans(scope)).toHaveLength(0);
  });
  it('shares simultaneous syncs and does not recreate an accepted local scan', async () => {
    await enqueue();
    let resolve;
    state.post.mockImplementation(() => new Promise((done) => { resolve = done; }));
    const first = worker.syncPendingOfflineScans(scope);
    const second = worker.syncPendingOfflineScans(scope);
    expect(second).toBe(first);
    await vi.waitFor(() => expect(state.post).toHaveBeenCalledTimes(1));
    resolve(success); await first;
    expect((await store.validateOfflineScan(scope, 'idk:v1:test')).status).toBe('connection_required');
    expect(state.db.prepare('SELECT COUNT(*) AS count FROM offline_scan_queue').get().count).toBe(1);
  });
  it('rejects unsupported local terminal states', async () => {
    const scan = await enqueue();
    await expect(store.settleOfflineScan(scope, scan.id, 'failed')).rejects.toThrow('Resolución');
    expect(await store.getPendingOfflineScans(scope)).toHaveLength(1);
  });
});

