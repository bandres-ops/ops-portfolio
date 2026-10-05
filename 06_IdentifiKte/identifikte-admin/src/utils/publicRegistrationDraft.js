export const PUBLIC_REGISTRATION_DRAFT_TTL_MS = 30 * 60 * 1000;
export const PUBLIC_REGISTRATION_DRAFT_VERSION = 1;

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const storageFor = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

const keyFor = (slug) => `identifikte_draft_${slug}`;
const excludedKey = /(?:password|token|secret|payment|card|cvv|cvc|security.?code)/i;

export const filterPersistableRegistrationData = (data, fields = []) => {
  if (!isRecord(data)) return {};
  const excludedFields = new Set(fields
    .filter((field) => field.type === 'file' || field.type === 'password' || excludedKey.test(field.key || ''))
    .map((field) => field.key));
  return Object.fromEntries(Object.entries(data).filter(([key, value]) => (
    !excludedFields.has(key) && !excludedKey.test(key) && !(typeof File !== 'undefined' && value instanceof File)
  )));
};

export const loadPublicRegistrationDraft = (slug, now = Date.now()) => {
  const storage = storageFor();
  if (!storage) return {};
  const key = keyFor(slug);
  let serialized;
  try {
    serialized = storage.getItem(key);
  } catch {
    return {};
  }
  if (!serialized) return {};
  let envelope;
  try {
    envelope = JSON.parse(serialized);
  } catch {
    try { storage.removeItem(key); } catch { /* Best effort cleanup. */ }
    return {};
  }
  try {
    const valid = isRecord(envelope)
      && envelope.version === PUBLIC_REGISTRATION_DRAFT_VERSION
      && Number.isFinite(envelope.savedAt)
      && Number.isFinite(envelope.expiresAt)
      && envelope.expiresAt > now
      && isRecord(envelope.data);
    if (!valid) {
      try { storage.removeItem(key); } catch { /* Best effort cleanup. */ }
      return {};
    }
    return envelope.data;
  } catch {
    return {};
  }
};

export const savePublicRegistrationDraft = (slug, data, fields, now = Date.now()) => {
  try {
    const storage = storageFor();
    if (!storage) return;
    const safeData = filterPersistableRegistrationData(data, fields);
    if (!Object.keys(safeData).length) return;
    storage.setItem(keyFor(slug), JSON.stringify({
      version: PUBLIC_REGISTRATION_DRAFT_VERSION,
      savedAt: now,
      expiresAt: now + PUBLIC_REGISTRATION_DRAFT_TTL_MS,
      data: safeData,
    }));
  } catch { /* Draft persistence is best effort and must not block registration. */ }
};

export const clearPublicRegistrationDraft = (slug) => {
  try {
    storageFor()?.removeItem(keyFor(slug));
  } catch { /* Draft cleanup is best effort. */ }
};

export const acceptRegistrationAndContinue = async ({ acceptRegistration, getCheckoutUrl, clearDraft, redirect, onCompleted }) => {
  const response = await acceptRegistration();
  const checkoutUrl = getCheckoutUrl(response);
  clearDraft();
  if (checkoutUrl) {
    redirect(checkoutUrl);
    return { checkoutUrl };
  }
  onCompleted(response);
  return { checkoutUrl: null };
};
