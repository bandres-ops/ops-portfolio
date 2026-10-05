import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = vi.hoisted(() => ({ secure: new Map(), legacy: new Map(), failSecureSet: false, failSecureRemove: false }));

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: vi.fn(async ({ key }) => ({ value: storage.legacy.get(key) ?? null })),
    set: vi.fn(async ({ key, value }) => { storage.legacy.set(key, value); }),
    remove: vi.fn(async ({ key }) => { storage.legacy.delete(key); }),
  },
}));
vi.mock('capacitor-secure-storage-plugin', () => ({
  SecureStoragePlugin: {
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
    storage.legacy.set('identifikte.mobile.refresh-token', 'legacy-refresh');
    const { clearNativeRefreshToken } = await import('../nativeAuthSession');

    await expect(clearNativeRefreshToken()).resolves.toBeUndefined();
    expect(storage.secure.size).toBe(0);
    expect(storage.legacy.size).toBe(0);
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
