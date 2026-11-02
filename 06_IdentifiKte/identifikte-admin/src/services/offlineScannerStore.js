import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';

export const LEGACY_OFFLINE_SCANNER_DATABASE = 'identifikte_offline_scanner';
const DATABASE_PREFIX = 'identifikte_offline_scanner_v2';
const CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
let connection;
const databases = new Map();
const isNative = () => Capacitor.isNativePlatform();

const stableIdentityPart = (value, label) => {
  const normalized = String(value || '').trim();
  if (!normalized || !/^[a-zA-Z0-9_-]{1,128}$/.test(normalized)) throw new Error(`La identidad offline no contiene ${label} válido.`);
  return normalized;
};
const ownerFrom = (scope = {}) => ({ organizationId: stableIdentityPart(scope.organizationId, 'una organización'), userId: stableIdentityPart(scope.userId, 'un usuario') });
const eventFrom = (scope = {}) => stableIdentityPart(scope.eventId, 'un evento');
export const offlineScannerDatabaseName = (scope = {}) => {
  const owner = ownerFrom(scope);
  return `${DATABASE_PREFIX}_${owner.organizationId}_${owner.userId}`;
};
const randomSecret = () => {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
};
const schema = `
  CREATE TABLE IF NOT EXISTS scanner_cache (event_id TEXT NOT NULL, code TEXT NOT NULL, registration_id TEXT NOT NULL, full_name TEXT NOT NULL, ticket_type TEXT, checked_in INTEGER NOT NULL DEFAULT 0, checked_in_at TEXT, PRIMARY KEY (event_id, code));
  CREATE TABLE IF NOT EXISTS offline_scan_queue (id TEXT PRIMARY KEY NOT NULL, event_id TEXT NOT NULL, code TEXT NOT NULL, scanned_at TEXT NOT NULL, created_at TEXT NOT NULL, sync_status TEXT NOT NULL DEFAULT 'pending', sync_message TEXT);
  CREATE UNIQUE INDEX IF NOT EXISTS offline_scan_queue_event_code_pending ON offline_scan_queue(event_id, code) WHERE sync_status = 'pending';
  CREATE TABLE IF NOT EXISTS scanner_cache_meta (event_id TEXT PRIMARY KEY NOT NULL, cached_at TEXT NOT NULL, records_count INTEGER NOT NULL DEFAULT 0);
`;

const getDatabase = async (scope) => {
  if (!isNative()) return null;
  const databaseName = offlineScannerDatabaseName(scope);
  if (databases.has(databaseName)) return databases.get(databaseName);
  connection = connection || new SQLiteConnection(CapacitorSQLite);
  const encryption = await connection.isInConfigEncryption();
  if (!encryption.result) throw new Error('El almacenamiento cifrado no está habilitado en esta aplicación.');
  const secretStored = await connection.isSecretStored();
  if (!secretStored.result) await connection.setEncryptionSecret(randomSecret());
  const consistency = await connection.checkConnectionsConsistency();
  const existing = await connection.isConnection(databaseName, false);
  const database = consistency.result && existing.result
    ? await connection.retrieveConnection(databaseName, false)
    : await connection.createConnection(databaseName, true, 'secret', 1, false);
  await database.open();
  await database.execute(schema);
  databases.set(databaseName, database);
  return database;
};

export const isOfflineScannerSupported = () => isNative();
export const getOfflineScannerStatus = async (scope) => {
  const db = await getDatabase(scope);
  if (!db) return { supported: false, ready: false, pending: 0 };
  const eventId = eventFrom(scope);
  const [meta, pending] = await Promise.all([
    db.query('SELECT cached_at, records_count FROM scanner_cache_meta WHERE event_id = ?', [eventId]),
    db.query("SELECT COUNT(*) AS count FROM offline_scan_queue WHERE event_id = ? AND sync_status = 'pending'", [eventId]),
  ]);
  const cachedAt = meta.values?.[0]?.cached_at || null;
  const cachedAtMs = cachedAt ? new Date(cachedAt).getTime() : 0;
  return { supported: true, ready: Boolean(cachedAt && Number.isFinite(cachedAtMs) && Date.now() - cachedAtMs <= CACHE_MAX_AGE_MS), cachedAt, recordsCount: Number(meta.values?.[0]?.records_count || 0), pending: Number(pending.values?.[0]?.count || 0) };
};

export const replaceOfflineScannerCache = async (scope, registrations) => {
  const db = await getDatabase(scope);
  if (!db) return getOfflineScannerStatus(scope);
  const eventId = eventFrom(scope);
  const cachedAt = new Date().toISOString();
  const rows = registrations.map((registration) => ({
    statement: 'INSERT INTO scanner_cache (event_id, code, registration_id, full_name, ticket_type, checked_in, checked_in_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    values: [eventId, registration.code, registration.registrationId, registration.fullName, typeof registration.ticketType === 'string' ? registration.ticketType : registration.ticketType?.name || registration.ticketType?.label || null, registration.checkedIn ? 1 : 0, registration.checkedInAt || null],
  }));
  await db.beginTransaction();
  try {
    await db.run('DELETE FROM scanner_cache WHERE event_id = ?', [eventId], false);
    for (let index = 0; index < rows.length; index += 500) await db.executeSet(rows.slice(index, index + 500), false);
    await db.run('INSERT INTO scanner_cache_meta (event_id, cached_at, records_count) VALUES (?, ?, ?) ON CONFLICT(event_id) DO UPDATE SET cached_at = excluded.cached_at, records_count = excluded.records_count', [eventId, cachedAt, registrations.length], false);
    await db.commitTransaction();
  } catch (error) {
    await db.rollbackTransaction().catch(() => {});
    throw error;
  }
  return getOfflineScannerStatus(scope);
};

export const validateOfflineScan = async (scope, code) => {
  const db = await getDatabase(scope);
  if (!db) return { status: 'unavailable' };
  const eventId = eventFrom(scope);
  const status = await getOfflineScannerStatus(scope);
  if (!status.ready) return { status: 'cache_expired', cachedAt: status.cachedAt };
  const result = await db.query('SELECT registration_id, full_name, ticket_type, checked_in, checked_in_at FROM scanner_cache WHERE event_id = ? AND code = ?', [eventId, code]);
  const registration = result.values?.[0];
  if (!registration) return { status: 'invalid' };
  if (Number(registration.checked_in)) return { status: 'already_used', registration };
  const id = crypto.randomUUID();
  const scannedAt = new Date().toISOString();
  await db.beginTransaction();
  try {
    await db.run('INSERT INTO offline_scan_queue (id, event_id, code, scanned_at, created_at) VALUES (?, ?, ?, ?, ?)', [id, eventId, code, scannedAt, scannedAt], false);
    await db.run('UPDATE scanner_cache SET checked_in = 1, checked_in_at = ? WHERE event_id = ? AND code = ?', [scannedAt, eventId, code], false);
    await db.commitTransaction();
  } catch (error) {
    await db.rollbackTransaction().catch(() => {});
    throw error;
  }
  return { status: 'valid', registration, id, scannedAt, pending: status.pending + 1 };
};

export const markOfflineScannerCheckedIn = async (scope, code, checkedInAt = new Date().toISOString()) => {
  const db = await getDatabase(scope);
  if (!db) return;
  await db.run('UPDATE scanner_cache SET checked_in = 1, checked_in_at = ? WHERE event_id = ? AND code = ?', [checkedInAt, eventFrom(scope), code]);
};
export const getPendingOfflineScans = async (scope) => {
  const db = await getDatabase(scope);
  if (!db) return [];
  const result = await db.query("SELECT id, code, scanned_at FROM offline_scan_queue WHERE event_id = ? AND sync_status = 'pending' ORDER BY created_at ASC", [eventFrom(scope)]);
  return result.values || [];
};
export const settleOfflineScan = async (scope, id, syncStatus, syncMessage = null) => {
  if (!['synced', 'conflict'].includes(syncStatus)) throw new Error('Resolución de escaneo no válida.');
  const db = await getDatabase(scope);
  if (!db) return;
  await db.run("UPDATE offline_scan_queue SET sync_status = ?, sync_message = ? WHERE id = ? AND event_id = ? AND sync_status = 'pending'", [syncStatus, syncMessage, id, eventFrom(scope)]);
};

export const isolateOfflineScannerOwner = async (owner) => {
  const db = await getDatabase(owner);
  if (!db) return { pending: 0 };
  await db.beginTransaction();
  try {
    await db.run('DELETE FROM scanner_cache', [], false);
    await db.run('DELETE FROM scanner_cache_meta', [], false);
    const pending = await db.query("SELECT COUNT(*) AS count FROM offline_scan_queue WHERE sync_status = 'pending'");
    await db.commitTransaction();
    return { pending: Number(pending.values?.[0]?.count || 0) };
  } catch (error) {
    await db.rollbackTransaction().catch(() => {});
    throw error;
  }
};
export const resetOfflineScannerConnectionsForTests = () => { connection = undefined; databases.clear(); };
