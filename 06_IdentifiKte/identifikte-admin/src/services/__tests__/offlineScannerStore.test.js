import { beforeEach, describe, expect, it, vi } from 'vitest';

const sqlite = vi.hoisted(() => {
  const databases = new Map();
  const database = (name) => {
    if (databases.has(name)) return databases.get(name);
    const state = { cache: new Map(), meta: new Map(), queue: new Map() };
    const eventCode = (eventId, code) => `${eventId}:${code}`;
    const db = {
      state,
      open: vi.fn(),
      execute: vi.fn(),
      beginTransaction: vi.fn(),
      commitTransaction: vi.fn(),
      rollbackTransaction: vi.fn(),
      executeSet: vi.fn(async (rows) => {
        rows.forEach(({ values }) => {
          const [eventId, code, registrationId, fullName, ticketType, checkedIn, checkedInAt] = values;
          state.cache.set(eventCode(eventId, code), { registration_id: registrationId, full_name: fullName, ticket_type: ticketType, checked_in: checkedIn, checked_in_at: checkedInAt });
        });
      }),
      run: vi.fn(async (sql, values = []) => {
        if (sql.startsWith('DELETE FROM scanner_cache WHERE')) {
          for (const key of state.cache.keys()) if (key.startsWith(`${values[0]}:`)) state.cache.delete(key);
        } else if (sql === 'DELETE FROM scanner_cache') {
          state.cache.clear();
        } else if (sql === 'DELETE FROM scanner_cache_meta') {
          state.meta.clear();
        } else if (sql.startsWith('INSERT INTO scanner_cache_meta')) {
          state.meta.set(values[0], { cached_at: values[1], records_count: values[2] });
        } else if (sql.startsWith('INSERT INTO offline_scan_queue')) {
          state.queue.set(values[0], { id: values[0], event_id: values[1], code: values[2], scanned_at: values[3], created_at: values[4], sync_status: 'pending', sync_message: null });
        } else if (sql.startsWith('UPDATE scanner_cache SET')) {
          const row = state.cache.get(eventCode(values[1], values[2]));
          if (row) Object.assign(row, { checked_in: 1, checked_in_at: values[0] });
        } else if (sql.startsWith('UPDATE offline_scan_queue SET')) {
          const row = state.queue.get(values[2]);
          if (row && row.event_id === values[3]) Object.assign(row, { sync_status: values[0], sync_message: values[1] });
        }
      }),
      query: vi.fn(async (sql, values = []) => {
        if (sql.startsWith('SELECT cached_at')) return { values: state.meta.has(values[0]) ? [state.meta.get(values[0])] : [] };
        if (sql.startsWith('SELECT registration_id')) {
          const row = state.cache.get(eventCode(values[0], values[1]));
          return { values: row ? [row] : [] };
        }
        if (sql.startsWith('SELECT id, code')) {
          return { values: [...state.queue.values()].filter((row) => row.event_id === values[0] && row.sync_status === 'pending').sort((a, b) => a.created_at.localeCompare(b.created_at)).map(({ id, code, scanned_at }) => ({ id, code, scanned_at })) };
        }
        if (sql.startsWith('SELECT COUNT(*)')) {
          const rows = [...state.queue.values()].filter((row) => row.sync_status === 'pending' && (!values.length || row.event_id === values[0]));
          return { values: [{ count: rows.length }] };
        }
        throw new Error(`Unexpected SQL: ${sql}`);
      }),
    };
    databases.set(name, db);
    return db;
  };
  return { databases, database, createdNames: [] };
});

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('@capacitor-community/sqlite', () => ({
  CapacitorSQLite: {},
  SQLiteConnection: class SQLiteConnection {
    async isInConfigEncryption() { return { result: true }; }
    async isSecretStored() { return { result: true }; }
    async setEncryptionSecret() {}
    async checkConnectionsConsistency() { return { result: true }; }
    async isConnection(name) { return { result: sqlite.databases.has(name) }; }
    async retrieveConnection(name) { return sqlite.database(name); }
    async createConnection(name) { sqlite.createdNames.push(name); return sqlite.database(name); }
  },
}));

describe('offline scanner owner isolation', () => {
  const ownerA = { organizationId: 'org-a', userId: 'user-a', eventId: 'event-1' };
  const ownerB = { organizationId: 'org-a', userId: 'user-b', eventId: 'event-1' };

  beforeEach(async () => {
    sqlite.databases.clear();
    sqlite.createdNames.length = 0;
    const { resetOfflineScannerConnectionsForTests } = await import('../offlineScannerStore');
    resetOfflineScannerConnectionsForTests();
  });

  it('keeps user A data and pending scans inaccessible to user B across logout and restart', async () => {
    const store = await import('../offlineScannerStore');
    await store.replaceOfflineScannerCache(ownerA, [{
      code: 'idk:v2:ticket-a',
      registrationId: 'registration-a',
      fullName: 'User A attendee',
      ticketType: 'General',
      checkedIn: false,
    }]);
    const accepted = await store.validateOfflineScan(ownerA, 'idk:v2:ticket-a');
    expect(accepted.status).toBe('connection_required');
    expect(await store.getPendingOfflineScans(ownerA)).toHaveLength(0);
    // A pending scan from an older app version still belongs only to its original owner.
    sqlite.database(store.offlineScannerDatabaseName(ownerA)).state.queue.set('legacy-pending', { id: 'legacy-pending', event_id: ownerA.eventId, code: 'idk:v2:ticket-a', scanned_at: new Date().toISOString(), created_at: new Date().toISOString(), sync_status: 'pending' });

    // Logout removes downloaded attendee data but deliberately preserves the
    // pending operation in A's isolated database so it is not silently lost.
    await expect(store.isolateOfflineScannerOwner(ownerA)).resolves.toEqual({ pending: 1 });
    expect((await store.getOfflineScannerStatus(ownerA)).ready).toBe(false);
    expect(await store.getPendingOfflineScans(ownerA)).toHaveLength(1);

    expect((await store.getOfflineScannerStatus(ownerB)).recordsCount).toBe(0);
    expect(await store.getPendingOfflineScans(ownerB)).toEqual([]);
    expect(store.offlineScannerDatabaseName(ownerB)).not.toBe(store.offlineScannerDatabaseName(ownerA));

    // A native process restart drops connections, not encrypted database data.
    store.resetOfflineScannerConnectionsForTests();
    const pendingAfterRestart = await store.getPendingOfflineScans(ownerA);
    expect(pendingAfterRestart).toHaveLength(1);

    // Only the original owner can later settle the preserved operation.
    await store.settleOfflineScan(ownerB, pendingAfterRestart[0].id, 'synced');
    expect(await store.getPendingOfflineScans(ownerA)).toHaveLength(1);
    await store.settleOfflineScan(ownerA, pendingAfterRestart[0].id, 'synced');
    expect(await store.getPendingOfflineScans(ownerA)).toEqual([]);
  });

  it('never opens the ownerless legacy database', async () => {
    const store = await import('../offlineScannerStore');
    await store.getOfflineScannerStatus(ownerA);

    expect(sqlite.createdNames).not.toContain(store.LEGACY_OFFLINE_SCANNER_DATABASE);
    expect(sqlite.createdNames).toEqual([store.offlineScannerDatabaseName(ownerA)]);
  });

  it('fails closed when a verified organization or user is missing', async () => {
    const store = await import('../offlineScannerStore');
    await expect(store.getOfflineScannerStatus({ eventId: 'event-1' }))
      .rejects.toThrow('identidad offline');
  });
});

