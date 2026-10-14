export const OFFLINE_WALLET_SCHEMA_VERSION = 2;
export const OFFLINE_WALLET_MAX_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

const DATABASE_NAME = 'identifikte-attendee-offline-wallet';
const DATABASE_VERSION = 2;
const STORE_NAME = 'tickets';
const QR_SIGNATURE = /^[A-Za-z0-9_-]{22}$/;

const parseDate = (value) => {
  const timestamp = value ? new Date(value).getTime() : Number.NaN;
  return Number.isFinite(timestamp) ? timestamp : null;
};

const hasValidQrPayload = (payload) => {
  if (typeof payload !== 'string') return false;
  const parts = payload.split(':');
  if (parts[0] !== 'idk') return false;
  if (parts[1] === 'v1') return parts.length === 5 && parts[2] && parts[3] && QR_SIGNATURE.test(parts[4]);
  if (parts[1] === 'v2') {
    return parts.length === 6
      && parts[2]
      && parts[3]
      && Number.isInteger(Number(parts[4]))
      && Number(parts[4]) >= 2
      && QR_SIGNATURE.test(parts[5]);
  }
  return false;
};

const projectOfflineTicket = (ticket, cachedAt, userId) => {
  if (!ticket || ticket.payment_status !== 'paid' || ticket.checked_in || !hasValidQrPayload(ticket.qr_payload)) {
    return null;
  }

  const eventEnd = parseDate(ticket.end_date);
  const eventStart = parseDate(ticket.start_date);
  const cachedAtMs = cachedAt.getTime();
  if (eventEnd === null || eventStart === null || eventStart > eventEnd || eventEnd <= cachedAtMs) return null;
  if (!ticket.id || !ticket.event_id || !ticket.event_name) return null;

  const expiresAtMs = Math.min(eventEnd, cachedAtMs + OFFLINE_WALLET_MAX_RETENTION_MS);
  if (expiresAtMs <= cachedAtMs) return null;

  return {
    schemaVersion: OFFLINE_WALLET_SCHEMA_VERSION,
    ownerId: String(userId),
    offlineTicketId: String(ticket.id),
    storageKey: `${String(userId)}:${String(ticket.id)}`,
    eventId: String(ticket.event_id),
    eventName: String(ticket.event_name),
    ticketType: String(ticket.ticket_type || ''),
    startDate: new Date(eventStart).toISOString(),
    endDate: new Date(eventEnd).toISOString(),
    qrPayload: ticket.qr_payload,
    cachedAt: new Date(cachedAtMs).toISOString(),
    expiresAt: new Date(expiresAtMs).toISOString(),
  };
};

const validStoredTicket = (ticket, now) => {
  if (!ticket || ticket.schemaVersion !== OFFLINE_WALLET_SCHEMA_VERSION) return false;
  const start = parseDate(ticket.startDate);
  const end = parseDate(ticket.endDate);
  const cachedAt = parseDate(ticket.cachedAt);
  const expiry = parseDate(ticket.expiresAt);
  return typeof ticket.ownerId === 'string'
    && ticket.ownerId.length > 0
    && typeof ticket.offlineTicketId === 'string'
    && ticket.offlineTicketId.length > 0
    && ticket.storageKey === `${ticket.ownerId}:${ticket.offlineTicketId}`
    && typeof ticket.eventId === 'string'
    && ticket.eventId.length > 0
    && typeof ticket.eventName === 'string'
    && ticket.eventName.trim().length > 0
    && typeof ticket.ticketType === 'string'
    && start !== null
    && end !== null
    && start <= end
    && cachedAt !== null
    && expiry !== null
    && expiry > now
    && expiry <= end
    && expiry <= cachedAt + OFFLINE_WALLET_MAX_RETENTION_MS
    && hasValidQrPayload(ticket.qrPayload);
};

const openDatabase = () => new Promise((resolve, reject) => {
  if (typeof indexedDB === 'undefined') {
    reject(new Error('IndexedDB is unavailable.'));
    return;
  }

  let request;
  try {
    request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
  } catch (error) {
    reject(error);
    return;
  }

  request.onupgradeneeded = () => {
    const db = request.result;
    if (db.objectStoreNames.contains(STORE_NAME)) db.deleteObjectStore(STORE_NAME);
    db.createObjectStore(STORE_NAME, { keyPath: 'storageKey' });
  };
  request.onsuccess = () => {
    request.result.onversionchange = () => request.result.close();
    resolve(request.result);
  };
  request.onerror = () => reject(request.error || new Error('Could not open offline wallet storage.'));
  request.onblocked = () => reject(new Error('Offline wallet storage upgrade is blocked.'));
});

const transactionCompletion = (transaction) => new Promise((resolve, reject) => {
  transaction.oncomplete = resolve;
  transaction.onerror = () => reject(transaction.error || new Error('Offline wallet transaction failed.'));
  transaction.onabort = () => reject(transaction.error || new Error('Offline wallet transaction was aborted.'));
});

const requestResult = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error('Offline wallet request failed.'));
});

export const replaceOfflineTickets = async (tickets, { now = new Date(), userId } = {}) => {
  if (!userId) return 0;
  const cachedAt = now instanceof Date ? now : new Date(now);
  const projected = (Array.isArray(tickets) ? tickets : [])
    .map((ticket) => projectOfflineTicket(ticket, cachedAt, userId))
    .filter(Boolean);
  const db = await openDatabase();

  try {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const done = transactionCompletion(transaction);
    const store = transaction.objectStore(STORE_NAME);
    store.clear();
    projected.forEach((ticket) => store.put(ticket));
    await done;
    return projected.length;
  } finally {
    db.close();
  }
};

export const cacheOfflineTicket = async (ticket, { now = new Date(), userId } = {}) => {
  if (!userId) return false;
  const cachedAt = now instanceof Date ? now : new Date(now);
  const projected = projectOfflineTicket(ticket, cachedAt, userId);
  if (!projected) return false;
  const db = await openDatabase();
  try {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const done = transactionCompletion(transaction);
    const store = transaction.objectStore(STORE_NAME);
    const records = await requestResult(store.getAll());
    if (records.some((record) => record?.ownerId !== String(userId))) store.clear();
    store.put(projected);
    await done;
    return true;
  } finally { db.close(); }
};

export const getOfflineTickets = async ({ now = Date.now(), ownerId } = {}) => {
  if (!ownerId) return [];
  const db = await openDatabase();
  try {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const done = transactionCompletion(transaction);
    const store = transaction.objectStore(STORE_NAME);
    const records = await requestResult(store.getAll());

    if (records.some((ticket) => ticket?.ownerId !== String(ownerId))) {
      store.clear();
      await done;
      return [];
    }

    if (records.some((ticket) => ticket?.schemaVersion !== OFFLINE_WALLET_SCHEMA_VERSION)) {
      store.clear();
      await done;
      return [];
    }

    const available = [];
    records.forEach((ticket) => {
      if (validStoredTicket(ticket, now)) available.push(ticket);
      else if (typeof ticket?.storageKey === 'string') store.delete(ticket.storageKey);
      else store.clear();
    });

    await done;
    return available;
  } finally {
    db.close();
  }
};

export const clearOfflineWalletForOtherUser = async (userId) => {
  await getOfflineTickets({ ownerId: userId });
};

export const clearOfflineWallet = async () => {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const done = transactionCompletion(transaction);
    transaction.objectStore(STORE_NAME).clear();
    await done;
  } finally {
    db.close();
  }
};
