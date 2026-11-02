import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearOfflineWallet,
  getOfflineTickets,
  OFFLINE_WALLET_MAX_RETENTION_MS,
  replaceOfflineTickets,
  cacheOfflineTicket,
} from '../offlineWalletStore';

const createFakeIndexedDB = () => {
  const data = new Map();
  let initialized = false;
  let failRead = false;
  let failWrite = false;
  const db = {
    objectStoreNames: { contains: (name) => name === 'tickets' },
    createObjectStore: () => {},
    deleteObjectStore: () => data.clear(),
    close: () => {},
    transaction: () => {
      const transaction = {};
      const finish = () => queueMicrotask(() => transaction.oncomplete?.());
      transaction.objectStore = () => ({
        clear: () => { data.clear(); finish(); },
        put: (record) => {
          if (failWrite) throw new Error('Synthetic IndexedDB write failure');
          data.set(record.storageKey, structuredClone(record));
          finish();
        },
        delete: (key) => { data.delete(key); finish(); },
        getAll: () => {
          const request = {};
          queueMicrotask(() => {
            if (failRead) {
              request.error = new Error('Synthetic IndexedDB read failure');
              request.onerror?.();
              return;
            }
            request.result = [...data.values()].map((record) => structuredClone(record));
            request.onsuccess?.();
            finish();
          });
          return request;
        },
      });
      return transaction;
    },
  };
  return {
    data,
    setFailRead: (value) => { failRead = value; },
    setFailWrite: (value) => { failWrite = value; },
    open: () => {
      const request = {};
      queueMicrotask(() => {
        request.result = db;
        if (!initialized) {
          initialized = true;
          request.onupgradeneeded?.();
        }
        request.onsuccess?.();
      });
      return request;
    },
  };
};

const validTicket = (overrides = {}) => ({
  id: 'registration-1',
  event_id: 'event-1',
  event_name: 'Evento de prueba',
  ticket_type: 'General',
  start_date: '2026-11-01T10:00:00.000Z',
  end_date: '2026-11-01T18:00:00.000Z',
  payment_status: 'paid',
  checked_in: false,
  qr_payload: `idk:v1:event-1:registration-1:${'a'.repeat(22)}`,
  email: 'private@example.test',
  full_name: 'Private Person',
  role: 'attendee',
  settings: { private: true },
  ...overrides,
});

describe('offline wallet IndexedDB projection', () => {
  let fake;
  beforeEach(() => {
    fake = createFakeIndexedDB();
    vi.stubGlobal('indexedDB', fake);
  });

  it('persists only the minimal DTO with QR payload and bounded event-based expiry', async () => {
    const now = new Date('2026-10-05T12:00:00.000Z');
    await replaceOfflineTickets([validTicket()], { now, userId: 'attendee-1' });
    const record = [...fake.data.values()][0];
    expect(record.qrPayload).toBe(validTicket().qr_payload);
    expect(record.expiresAt).toBe('2026-11-01T18:00:00.000Z');
    expect(Object.keys(record).sort()).toEqual([
      'cachedAt', 'endDate', 'eventId', 'eventName', 'expiresAt', 'offlineTicketId',
      'ownerId', 'qrPayload', 'schemaVersion', 'startDate', 'storageKey', 'ticketType',
    ].sort());
    expect(JSON.stringify(record)).not.toMatch(/email|full_name|role|settings|payment/);
    expect(OFFLINE_WALLET_MAX_RETENTION_MS).toBe(30 * 24 * 60 * 60 * 1000);
  });

  it('caps offline retention at 30 days even when the event ends later', async () => {
    const now = new Date('2026-10-05T12:00:00.000Z');
    await replaceOfflineTickets([validTicket({ end_date: '2027-02-01T18:00:00.000Z' })], { now, userId: 'attendee-1' });
    expect([...fake.data.values()][0].expiresAt).toBe('2026-11-04T12:00:00.000Z');
  });

  it('replaces the prior set and excludes expired, checked-in, unpaid, and malformed QR records', async () => {
    const now = new Date('2026-10-05T12:00:00.000Z');
    await replaceOfflineTickets([validTicket()], { now, userId: 'attendee-1' });
    await replaceOfflineTickets([
      validTicket({ id: 'not-paid', payment_status: 'pending' }),
      validTicket({ id: 'checked', checked_in: true }),
      validTicket({ id: 'bad-qr', qr_payload: 'not-a-credential' }),
      validTicket({ id: 'past', end_date: '2026-10-01T00:00:00.000Z' }),
    ], { now, userId: 'attendee-1' });
    expect(await getOfflineTickets({ now, ownerId: 'attendee-1' })).toEqual([]);
  });

  it('expires stored records and clears when a schema version is unknown', async () => {
    const now = new Date('2026-10-05T12:00:00.000Z');
    await replaceOfflineTickets([validTicket()], { now, userId: 'attendee-1' });
    expect(await getOfflineTickets({ now: new Date('2026-12-02T00:00:00.000Z'), ownerId: 'attendee-1' })).toEqual([]);
    await replaceOfflineTickets([validTicket()], { now, userId: 'attendee-1' });
    const record = [...fake.data.values()][0];
    fake.data.set(record.storageKey, { ...record, schemaVersion: 999 });
    expect(await getOfflineTickets({ now, ownerId: 'attendee-1' })).toEqual([]);
    expect(fake.data.size).toBe(0);
  });

  it('isolates a cached wallet by owner and clears it when a different session is confirmed', async () => {
    const now = new Date('2026-10-05T12:00:00.000Z');
    await replaceOfflineTickets([validTicket()], { now, userId: 'attendee-a' });
    const { clearOfflineWalletForOtherUser } = await import('../offlineWalletStore');
    await clearOfflineWalletForOtherUser('attendee-b');
    expect(await getOfflineTickets({ now, ownerId: 'attendee-a' })).toEqual([]);
  });

  it('does not return another owner’s wallet when an owner scope is supplied', async () => {
    const now = new Date('2026-10-05T12:00:00.000Z');
    await replaceOfflineTickets([validTicket()], { now, userId: 'attendee-a' });
    expect(await getOfflineTickets({ now, ownerId: 'attendee-b' })).toEqual([]);
    expect(fake.data.size).toBe(0);
  });

  it('treats unavailable IndexedDB as a rejected best-effort operation', async () => {
    vi.stubGlobal('indexedDB', undefined);
    expect(await getOfflineTickets()).toEqual([]);
    await expect(getOfflineTickets({ ownerId: 'attendee-a' })).rejects.toThrow('IndexedDB is unavailable');
    await expect(clearOfflineWallet()).rejects.toThrow('IndexedDB is unavailable');
  });

  it('surfaces open, read, and write failures to best-effort callers', async () => {
    vi.stubGlobal('indexedDB', { open: () => { throw new Error('Synthetic open failure'); } });
    await expect(getOfflineTickets({ ownerId: 'attendee-a' })).rejects.toThrow('Synthetic open failure');

    vi.stubGlobal('indexedDB', fake);
    fake.setFailRead(true);
    await expect(getOfflineTickets({ ownerId: 'attendee-a' })).rejects.toThrow('Synthetic IndexedDB read failure');
    fake.setFailRead(false);
    fake.setFailWrite(true);
    await expect(replaceOfflineTickets([validTicket()], {
      now: new Date('2026-10-05T12:00:00.000Z'), userId: 'attendee-a',
    })).rejects.toThrow('Synthetic IndexedDB write failure');
  });

  it('removes structurally corrupt data without returning it', async () => {
    const now = new Date('2026-10-05T12:00:00.000Z');
    await replaceOfflineTickets([validTicket()], { now, userId: 'attendee-1' });
    const record = [...fake.data.values()][0];
    fake.data.set(record.storageKey, { ...record, qrPayload: 'corrupt' });
    expect(await getOfflineTickets({ now, ownerId: 'attendee-1' })).toEqual([]);
    expect(fake.data.size).toBe(0);
  });

  it('never reads private tickets without an authenticated owner and caches only the owner namespace', async () => {
    const now = new Date('2026-10-05T12:00:00.000Z');
    await cacheOfflineTicket(validTicket(), { now, userId: 'attendee-a' });
    expect(await getOfflineTickets({ now })).toEqual([]);
    expect(await getOfflineTickets({ now, ownerId: 'attendee-b' })).toEqual([]);
    expect(fake.data.size).toBe(0);
    await cacheOfflineTicket(validTicket(), { now, userId: 'attendee-a' });
    expect(await getOfflineTickets({ now, ownerId: 'attendee-a' })).toHaveLength(1);
  });
});
