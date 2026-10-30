import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';

const DATABASE = 'identifikte_offline_scanner';
const CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

let connection;
let database;

const isNative = () => Capacitor.isNativePlatform();

const randomSecret = () => {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

const schema = `
  CREATE TABLE IF NOT EXISTS scanner_cache (
    event_id TEXT NOT NULL,
    code TEXT NOT NULL,
    registration_id TEXT NOT NULL,
    full_name TEXT NOT NULL,
    ticket_type TEXT,
    checked_in INTEGER NOT NULL DEFAULT 0,
    checked_in_at TEXT,
    PRIMARY KEY (event_id, code)
  );
  CREATE TABLE IF NOT EXISTS offline_scan_queue (
    id TEXT PRIMARY KEY NOT NULL,
    event_id TEXT NOT NULL,
    code TEXT NOT NULL,
    scanned_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    sync_status TEXT NOT NULL DEFAULT 'pending',
    sync_message TEXT
  );
  CREATE UNIQUE INDEX IF NOT EXISTS offline_scan_queue_event_code_pending
    ON offline_scan_queue(event_id, code)
    WHERE sync_status = 'pending';
  CREATE TABLE IF NOT EXISTS scanner_cache_meta (
    event_id TEXT PRIMARY KEY NOT NULL,
    cached_at TEXT NOT NULL,
    records_count INTEGER NOT NULL DEFAULT 0
  );
`;

const getDatabase = async () => {
  if (!isNative()) return null;
  if (database) return database;

  connection = connection || new SQLiteConnection(CapacitorSQLite);
  const encryption = await connection.isInConfigEncryption();
  if (!encryption.result) {
    throw new Error('El almacenamiento cifrado no está habilitado en esta aplicación.');
  }

  const secretStored = await connection.isSecretStored();
  if (!secretStored.result) await connection.setEncryptionSecret(randomSecret());

  const consistency = await connection.checkConnectionsConsistency();
  const existing = await connection.isConnection(DATABASE, false);
  database = consistency.result && existing.result
    ? await connection.retrieveConnection(DATABASE, false)
    : await connection.createConnection(DATABASE, true, 'secret', 1, false);

  await database.open();
  await database.execute(schema);
  return database;
};

export const isOfflineScannerSupported = () => isNative();

export const getOfflineScannerStatus = async (eventId) => {
  const db = await getDatabase();
  if (!db) return { supported: false, ready: false, pending: 0 };
  const [meta, pending] = await Promise.all([
    db.query('SELECT cached_at, records_count FROM scanner_cache_meta WHERE event_id = ?', [eventId]),
    db.query("SELECT COUNT(*) AS count FROM offline_scan_queue WHERE event_id = ? AND sync_status = 'pending'", [eventId]),
  ]);
  const cachedAt = meta.values?.[0]?.cached_at || null;
  const cachedAtMs = cachedAt ? new Date(cachedAt).getTime() : 0;
  return {
    supported: true,
    ready: Boolean(cachedAt && Number.isFinite(cachedAtMs) && Date.now() - cachedAtMs <= CACHE_MAX_AGE_MS),
    cachedAt,
    recordsCount: Number(meta.values?.[0]?.records_count || 0),
    pending: Number(pending.values?.[0]?.count || 0),
  };
};

export const replaceOfflineScannerCache = async (eventId, registrations) => {
  const db = await getDatabase();
  if (!db) return getOfflineScannerStatus(eventId);
  const cachedAt = new Date().toISOString();
  const rows = registrations.map((registration) => ({
    statement: `INSERT INTO scanner_cache (event_id, code, registration_id, full_name, ticket_type, checked_in, checked_in_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
    values: [
      eventId,
      registration.code,
      registration.registrationId,
      registration.fullName,
      typeof registration.ticketType === 'string'
        ? registration.ticketType
        : registration.ticketType?.name || registration.ticketType?.label || null,
      registration.checkedIn ? 1 : 0,
      registration.checkedInAt || null,
    ],
  }));
  await db.beginTransaction();
  try {
    await db.run('DELETE FROM scanner_cache WHERE event_id = ?', [eventId], false);
    for (let index = 0; index < rows.length; index += 500) {
      await db.executeSet(rows.slice(index, index + 500), false);
    }
    await db.run(
      `INSERT INTO scanner_cache_meta (event_id, cached_at, records_count) VALUES (?, ?, ?)
       ON CONFLICT(event_id) DO UPDATE SET cached_at = excluded.cached_at, records_count = excluded.records_count`,
      [eventId, cachedAt, registrations.length],
      false,
    );
    await db.commitTransaction();
  } catch (error) {
    await db.rollbackTransaction().catch(() => {});
    throw error;
  }
  return getOfflineScannerStatus(eventId);
};

export const validateOfflineScan = async (eventId, code) => {
  const db = await getDatabase();
  if (!db) return { status: 'unavailable' };
  const status = await getOfflineScannerStatus(eventId);
  if (!status.ready) return { status: 'cache_expired', cachedAt: status.cachedAt };

  const result = await db.query(
    'SELECT registration_id, full_name, ticket_type, checked_in, checked_in_at FROM scanner_cache WHERE event_id = ? AND code = ?',
    [eventId, code],
  );
  const registration = result.values?.[0];
  if (!registration) return { status: 'invalid' };
  if (Number(registration.checked_in)) return { status: 'already_used', registration };

  const id = crypto.randomUUID();
  const scannedAt = new Date().toISOString();
  await db.beginTransaction();
  try {
    await db.run(
      'INSERT INTO offline_scan_queue (id, event_id, code, scanned_at, created_at) VALUES (?, ?, ?, ?, ?)',
      [id, eventId, code, scannedAt, scannedAt],
      false,
    );
    await db.run(
      'UPDATE scanner_cache SET checked_in = 1, checked_in_at = ? WHERE event_id = ? AND code = ?',
      [scannedAt, eventId, code],
      false,
    );
    await db.commitTransaction();
  } catch (error) {
    await db.rollbackTransaction().catch(() => {});
    throw error;
  }
  return { status: 'valid', registration, id, scannedAt, pending: status.pending + 1 };
};

export const markOfflineScannerCheckedIn = async (eventId, code, checkedInAt = new Date().toISOString()) => {
  const db = await getDatabase();
  if (!db) return;
  await db.run(
    'UPDATE scanner_cache SET checked_in = 1, checked_in_at = ? WHERE event_id = ? AND code = ?',
    [checkedInAt, eventId, code],
  );
};

export const getPendingOfflineScans = async (eventId) => {
  const db = await getDatabase();
  if (!db) return [];
  const result = await db.query(
    "SELECT id, code, scanned_at FROM offline_scan_queue WHERE event_id = ? AND sync_status = 'pending' ORDER BY created_at ASC",
    [eventId],
  );
  return result.values || [];
};

export const settleOfflineScan = async (id, syncStatus, syncMessage = null) => {
  if (!['synced', 'conflict'].includes(syncStatus)) throw new Error('Resolución de escaneo no válida.');
  const db = await getDatabase();
  if (!db) return;
  await db.run("UPDATE offline_scan_queue SET sync_status = ?, sync_message = ? WHERE id = ? AND sync_status = 'pending'", [syncStatus, syncMessage, id]);
};
