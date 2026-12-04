// Resilience queue for staff scans in the web PWA.
//
// Policy: validating an entry ALWAYS requires connection (the server performs
// payment/revocation checks). This queue never admits anyone offline; it only
// makes sure a scan taken while the network is down is not lost — it is stored
// locally and replayed against the scan endpoint when connectivity returns, so
// the attendance record and any server-side side effects are reconciled.
//
// Backed by IndexedDB (available in every PWA browser, unlike the native
// SQLite store the Capacitor admin build uses).

const DB_NAME = 'identifikte_staff_scan_queue';
const STORE = 'pending_scans';
const DB_VERSION = 1;

const hasIndexedDb = () =>
  typeof indexedDB !== 'undefined' && indexedDB !== null;

let dbPromise = null;

const openDb = () => {
  if (!hasIndexedDb()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    let request;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      resolve(null);
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('by_event', 'eventId', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  }).catch(() => null);

  return dbPromise;
};

const tx = async (mode, run) => {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve, reject) => {
    let result;
    const transaction = db.transaction(STORE, mode);
    const store = transaction.objectStore(STORE);
    Promise.resolve(run(store))
      .then((value) => { result = value; })
      .catch(reject);
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
};

const reqToPromise = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const newId = () =>
  globalThis.crypto?.randomUUID?.() ||
  `scan-${Date.now()}-${Math.random().toString(16).slice(2)}`;

export const isOfflineQueueSupported = () => hasIndexedDb();

/** Persist a scan that could not reach the server. */
export const enqueueScan = async ({ eventId, code }) => {
  const entry = {
    id: newId(),
    eventId: String(eventId),
    code: String(code),
    scannedAt: new Date().toISOString(),
  };
  await tx('readwrite', (store) => reqToPromise(store.put(entry)));
  return entry;
};

/** How many scans are waiting to sync for this event. */
export const countPendingScans = async (eventId) => {
  const result = await tx('readonly', async (store) => {
    const index = store.index('by_event');
    return reqToPromise(index.getAll(IDBKeyRange.only(String(eventId))));
  });
  return Array.isArray(result) ? result.length : 0;
};

const listPendingScans = async (eventId) => {
  const result = await tx('readonly', async (store) => {
    const index = store.index('by_event');
    return reqToPromise(index.getAll(IDBKeyRange.only(String(eventId))));
  });
  if (!Array.isArray(result)) return [];
  return result.sort((a, b) => String(a.scannedAt).localeCompare(String(b.scannedAt)));
};

const removeScan = (id) => tx('readwrite', (store) => reqToPromise(store.delete(id)));

/**
 * Replay every queued scan for an event against `submit(code, scannedAt)`.
 * `submit` must resolve on a server answer (2xx) and reject on a network
 * failure so the entry stays queued for the next attempt.
 * Returns { synced, failed, remaining }.
 */
export const flushQueue = async (eventId, submit) => {
  const pending = await listPendingScans(eventId);
  let synced = 0;
  let failed = 0;

  for (const entry of pending) {
    try {
      await submit(entry.code, entry.scannedAt);
      await removeScan(entry.id);
      synced += 1;
    } catch {
      // Keep it queued; stop on the first network failure to avoid hammering.
      failed += 1;
      break;
    }
  }

  const remaining = await countPendingScans(eventId);
  return { synced, failed, remaining };
};
