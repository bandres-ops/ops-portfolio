import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = vi.hoisted(() => ({ secure: new Map(), legacy: new Map(), nativePlatform: true, platform: 'android', secureStorageAvailable: true, failSecureSet: false, failSecureRemove: false }));

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => storage.nativePlatform, getPlatform: () => storage.platform } }));
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: vi.fn(async ({ key }) => ({ value: storage.legacy.get(key) ?? null })),
    set: vi.fn(async ({ key, value }) => { storage.legacy.set(key, value); }),
    remove: vi.fn(async ({ key }) => { storage.legacy.delete(key); }),
  },
}));
vi.mock('capacitor-secure-storage-plugin', () => ({
  SecureStoragePlugin: {
    getSecureStorageStatus: vi.fn(async () => ({ value: storage.secureStorageAvailable })),
    keys: vi.fn(async () => ({ value: [...storage.secure.keys()] })),
    get: vi.fn(async ({ key }) => ({ value: storage.secure.get(key) })),
    set: vi.fn(async ({ key, value }) => {
      if (storage.failSecureSet) throw new Error('secure write failed');
      storage.secure.set(key, value);
      return { value: true };
    }),
    remove: vi.fn(async ({ key }) => {
      if (storage.failSecureRemove) throw new Error('secure delete failed');
      storage.secure.delete(key);
      return { value: true };
    }),
  },
}));

describe('native refresh token storage', () => {
  beforeEach(() => {
    storage.secure.clear();
    storage.legacy.clear();
    storage.nativePlatform = true;
    storage.platform = 'android';
    storage.secureStorageAvailable = true;
    storage.failSecureSet = false;
    storage.failSecureRemove = false;
    vi.clearAllMocks();
  });

  it('writes a new refresh token only to secure storage', async () => {
    const { setNativeRefreshToken } = await import('../nativeAuthSession');
    await setNativeRefreshToken('synthetic-refresh');

    expect(storage.secure.get('identifikte.mobile.refresh-token.v1')).toBe('synthetic-refresh');
    expect(storage.legacy.size).toBe(0);
    const { Preferences } = await import('@capacitor/preferences');
    expect(Preferences.set).not.toHaveBeenCalled();
  });

  it('fails closed when Android Keystore mode is unavailable and persists no refresh token', async () => {
    storage.secureStorageAvailable = false;
    const { setNativeRefreshToken } = await import('../nativeAuthSession');
    const { SecureStoragePlugin } = await import('capacitor-secure-storage-plugin');
    const { Preferences } = await import('@capacitor/preferences');

    await expect(setNativeRefreshToken('synthetic-refresh')).rejects.toThrow('Native secure session storage failed.');

    expect(SecureStoragePlugin.getSecureStorageStatus).toHaveBeenCalledTimes(1);
    expect(SecureStoragePlugin.set).not.toHaveBeenCalled();
    expect(storage.secure.size).toBe(0);
    expect(storage.legacy.size).toBe(0);
    expect(Preferences.set).not.toHaveBeenCalled();
  });

  it('does not migrate or delete a legacy token while Android Keystore mode is unavailable', async () => {
    storage.secureStorageAvailable = false;
    storage.legacy.set('identifikte.mobile.refresh-token', 'synthetic-legacy-refresh');
    const { getNativeRefreshToken } = await import('../nativeAuthSession');
    const { SecureStoragePlugin } = await import('capacitor-secure-storage-plugin');
    const { Preferences } = await import('@capacitor/preferences');

    await expect(getNativeRefreshToken()).rejects.toThrow('Native session storage could not be migrated safely.');

    expect(SecureStoragePlugin.set).not.toHaveBeenCalled();
    expect(Preferences.get).not.toHaveBeenCalled();
    expect(Preferences.remove).not.toHaveBeenCalled();
    expect(storage.legacy.get('identifikte.mobile.refresh-token')).toBe('synthetic-legacy-refresh');
    expect(storage.secure.size).toBe(0);
  });

  it('leaves browser auth storage behavior outside the Android Keystore guard', async () => {
    storage.nativePlatform = false;
    storage.platform = 'web';
    const { setNativeRefreshToken, getNativeRefreshToken } = await import('../nativeAuthSession');
    const { SecureStoragePlugin } = await import('capacitor-secure-storage-plugin');

    await expect(setNativeRefreshToken('synthetic-refresh')).resolves.toBeUndefined();
    await expect(getNativeRefreshToken()).resolves.toBeNull();
    expect(SecureStoragePlugin.getSecureStorageStatus).not.toHaveBeenCalled();
    expect(SecureStoragePlugin.set).not.toHaveBeenCalled();
    expect(storage.secure.size).toBe(0);
    expect(storage.legacy.size).toBe(0);
  });

  it('uses an existing secure token and removes any plaintext legacy copy', async () => {
    storage.secure.set('identifikte.mobile.refresh-token.v1', 'secure-refresh');
    storage.legacy.set('identifikte.mobile.refresh-token', 'legacy-refresh');
    const { getNativeRefreshToken } = await import('../nativeAuthSession');

    await expect(getNativeRefreshToken()).resolves.toBe('secure-refresh');
    expect(storage.legacy.size).toBe(0);
  });

  it('migrates a legacy token only after secure write verification', async () => {
    storage.legacy.set('identifikte.mobile.refresh-token', 'legacy-refresh');
    const { getNativeRefreshToken } = await import('../nativeAuthSession');

    await expect(getNativeRefreshToken()).resolves.toBe('legacy-refresh');
    expect(storage.secure.get('identifikte.mobile.refresh-token.v1')).toBe('legacy-refresh');
    expect(storage.legacy.size).toBe(0);
  });

  it('preserves the legacy token when the secure migration write fails', async () => {
    storage.legacy.set('identifikte.mobile.refresh-token', 'legacy-refresh');
    storage.failSecureSet = true;
    const { getNativeRefreshToken } = await import('../nativeAuthSession');

    await expect(getNativeRefreshToken()).rejects.toThrow('Native session storage could not be migrated safely.');
    expect(storage.legacy.get('identifikte.mobile.refresh-token')).toBe('legacy-refresh');
    expect(storage.secure.size).toBe(0);
  });

  it('removes both secure and legacy token values during logout cleanup', async () => {
    storage.secure.set('identifikte.mobile.refresh-token.v1', 'secure-refresh');
    storage.secure.set('identifikte.mobile.offline-identity.v1', '{"id":"user-a"}');
    storage.legacy.set('identifikte.mobile.refresh-token', 'legacy-refresh');
    const { clearNativeRefreshToken } = await import('../nativeAuthSession');

    await expect(clearNativeRefreshToken()).resolves.toBeUndefined();
    expect(storage.secure.size).toBe(0);
    expect(storage.legacy.size).toBe(0);
  });

  it('stores and reads the verified offline owner only from secure storage', async () => {
    const { getNativeOfflineIdentity, setNativeOfflineIdentity } = await import('../nativeAuthSession');
    await setNativeOfflineIdentity({ id: 'user-a', organizationId: 'org-a', role: 'STAFF', email: 'a@example.test' });

    await expect(getNativeOfflineIdentity()).resolves.toMatchObject({
      version: 1,
      id: 'user-a',
      organizationId: 'org-a',
      role: 'STAFF',
      email: 'a@example.test',
    });
    expect(storage.legacy.size).toBe(0);
  });

  it('rejects an incomplete owner instead of creating an unscoped offline identity', async () => {
    const { setNativeOfflineIdentity } = await import('../nativeAuthSession');
    await expect(setNativeOfflineIdentity({ id: 'user-a', role: 'STAFF' }))
      .rejects.toThrow('Authenticated identity is incomplete.');
    expect(storage.secure.has('identifikte.mobile.offline-identity.v1')).toBe(false);
  });

  it('clears secure and legacy tokens even when secure delete fails', async () => {
    storage.secure.set('identifikte.mobile.refresh-token.v1', 'secure-refresh');
    storage.legacy.set('identifikte.mobile.refresh-token', 'legacy-refresh');
    storage.failSecureRemove = true;
    const { clearNativeRefreshToken } = await import('../nativeAuthSession');

    await expect(clearNativeRefreshToken()).rejects.toThrow('Native session storage cleanup failed.');
    expect(storage.legacy.size).toBe(0);
  });
});
