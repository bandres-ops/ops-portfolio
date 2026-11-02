import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { SecureStoragePlugin } from 'capacitor-secure-storage-plugin';

const REFRESH_TOKEN_KEY = 'identifikte.mobile.refresh-token';
const SECURE_REFRESH_TOKEN_KEY = 'identifikte.mobile.refresh-token.v1';
const SECURE_OFFLINE_IDENTITY_KEY = 'identifikte.mobile.offline-identity.v1';
const LEGACY_TOKEN_CLEANUP_ERROR = 'Native session storage could not be migrated safely.';
let migrationPromise = null;

export const isNativeMobileApp = () => Capacitor.isNativePlatform();

const assertSecureAndroidStorageAvailable = async () => {
  if (Capacitor.getPlatform() !== 'android') return;
  const { value: available } = await SecureStoragePlugin.getSecureStorageStatus();
  if (available !== true) throw new Error('Native secure session storage is unavailable.');
};

const removeLegacyRefreshToken = async () => {
  await Preferences.remove({ key: REFRESH_TOKEN_KEY });
  const { value } = await Preferences.get({ key: REFRESH_TOKEN_KEY });
  if (value) throw new Error(LEGACY_TOKEN_CLEANUP_ERROR);
};

const removeSecureRefreshToken = async () => {
  const { value: secureKeys = [] } = await SecureStoragePlugin.keys();
  if (secureKeys.includes(SECURE_REFRESH_TOKEN_KEY)) {
    const result = await SecureStoragePlugin.remove({ key: SECURE_REFRESH_TOKEN_KEY });
    if (result?.value !== true) throw new Error('Secure removal failed');
  }
  const { value: remainingKeys = [] } = await SecureStoragePlugin.keys();
  if (remainingKeys.includes(SECURE_REFRESH_TOKEN_KEY)) throw new Error('Secure removal verification failed');
};

const removeSecureOfflineIdentity = async () => {
  const { value: secureKeys = [] } = await SecureStoragePlugin.keys();
  if (!secureKeys.includes(SECURE_OFFLINE_IDENTITY_KEY)) return;
  const result = await SecureStoragePlugin.remove({ key: SECURE_OFFLINE_IDENTITY_KEY });
  if (result?.value !== true) throw new Error('Secure identity removal failed');
};

const normalizeOfflineIdentity = (user) => {
  if (!user?.id || !user?.organizationId || !user?.role) throw new Error('Authenticated identity is incomplete.');
  return {
    version: 1,
    id: String(user.id),
    organizationId: String(user.organizationId),
    role: String(user.role),
    email: user.email ? String(user.email) : null,
    fullName: user.fullName || user.full_name || null,
    verifiedAt: Date.now(),
  };
};

const migrateOrReadNativeRefreshToken = async () => {
  await assertSecureAndroidStorageAvailable();
  const { value: secureKeys = [] } = await SecureStoragePlugin.keys();
  if (secureKeys.includes(SECURE_REFRESH_TOKEN_KEY)) {
    const { value } = await SecureStoragePlugin.get({ key: SECURE_REFRESH_TOKEN_KEY });
    await removeLegacyRefreshToken();
    return value || null;
  }

  const { value: legacyToken } = await Preferences.get({ key: REFRESH_TOKEN_KEY });
  if (!legacyToken) return null;

  const writeResult = await SecureStoragePlugin.set({ key: SECURE_REFRESH_TOKEN_KEY, value: legacyToken });
  if (writeResult?.value !== true) throw new Error(LEGACY_TOKEN_CLEANUP_ERROR);
  const { value: verifiedToken } = await SecureStoragePlugin.get({ key: SECURE_REFRESH_TOKEN_KEY });
  if (verifiedToken !== legacyToken) throw new Error(LEGACY_TOKEN_CLEANUP_ERROR);

  await removeLegacyRefreshToken();
  return verifiedToken;
};

export const getNativeRefreshToken = async () => {
  if (!isNativeMobileApp()) return null;
  if (!migrationPromise) {
    migrationPromise = migrateOrReadNativeRefreshToken()
      .catch(() => {
        throw new Error(LEGACY_TOKEN_CLEANUP_ERROR);
      })
      .finally(() => { migrationPromise = null; });
  }
  return migrationPromise;
};

export const setNativeRefreshToken = async (token) => {
  if (!isNativeMobileApp() || !token) return;
  try {
    await assertSecureAndroidStorageAvailable();
    const result = await SecureStoragePlugin.set({ key: SECURE_REFRESH_TOKEN_KEY, value: token });
    if (result?.value !== true) throw new Error('Secure write failed');
    const { value } = await SecureStoragePlugin.get({ key: SECURE_REFRESH_TOKEN_KEY });
    if (value !== token) throw new Error('Secure write verification failed');
    await removeLegacyRefreshToken();
  } catch {
    throw new Error('Native secure session storage failed.');
  }
};

export const setNativeOfflineIdentity = async (user) => {
  if (!isNativeMobileApp()) return;
  const identity = normalizeOfflineIdentity(user);
  try {
    await assertSecureAndroidStorageAvailable();
    const value = JSON.stringify(identity);
    const result = await SecureStoragePlugin.set({ key: SECURE_OFFLINE_IDENTITY_KEY, value });
    if (result?.value !== true) throw new Error('Secure identity write failed');
    const stored = await SecureStoragePlugin.get({ key: SECURE_OFFLINE_IDENTITY_KEY });
    if (stored.value !== value) throw new Error('Secure identity verification failed');
  } catch {
    throw new Error('Native offline identity storage failed.');
  }
};

export const getNativeOfflineIdentity = async () => {
  if (!isNativeMobileApp()) return null;
  try {
    await assertSecureAndroidStorageAvailable();
    const { value: secureKeys = [] } = await SecureStoragePlugin.keys();
    if (!secureKeys.includes(SECURE_OFFLINE_IDENTITY_KEY)) return null;
    const { value } = await SecureStoragePlugin.get({ key: SECURE_OFFLINE_IDENTITY_KEY });
    const identity = JSON.parse(value || 'null');
    if (identity?.version !== 1 || !identity.id || !identity.organizationId || !identity.role) return null;
    return identity;
  } catch {
    return null;
  }
};

export const clearNativeRefreshToken = async () => {
  if (!isNativeMobileApp()) return;
  const cleanupResults = await Promise.allSettled([
    removeSecureRefreshToken(),
    removeSecureOfflineIdentity(),
    removeLegacyRefreshToken(),
  ]);
  if (cleanupResults.some((result) => result.status === 'rejected')) {
    throw new Error('Native session storage cleanup failed.');
  }
};
