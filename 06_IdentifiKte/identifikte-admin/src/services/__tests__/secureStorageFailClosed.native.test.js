import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const pluginRoot = resolve('.', 'node_modules/capacitor-secure-storage-plugin');
const storageHelper = readFileSync(join(pluginRoot, 'android/src/main/java/com/whitestein/securestorage/PasswordStorageHelper.java'), 'utf8');
const pluginBridge = readFileSync(join(pluginRoot, 'android/src/main/java/com/whitestein/securestorage/SecureStoragePluginPlugin.java'), 'utf8');
const pluginTypes = readFileSync(join(pluginRoot, 'dist/esm/definitions.d.ts'), 'utf8');

describe('Android secure storage fail-closed patch', () => {
  it('removes the legacy Base64-only storage backend', () => {
    expect(storageHelper).not.toContain('PasswordStorageHelper_SDK16');
    expect(storageHelper).not.toContain('Base64.encodeToString(data, Base64.DEFAULT)');
    expect(storageHelper).not.toContain('Base64.decode(res, Base64.DEFAULT)');
  });

  it('reports Keystore availability and leaves secure mode unavailable after initialization failure', () => {
    expect(storageHelper).toContain('if (isInitialized) passwordStorage = keystoreStorage;');
    expect(storageHelper).toContain('public boolean isSecureStorageAvailable()');
    expect(storageHelper).toContain('Android Keystore secure storage is unavailable');
    expect(pluginBridge).toContain('public void getSecureStorageStatus(PluginCall call)');
    expect(pluginTypes).toContain('getSecureStorageStatus(): Promise<{');
  });

  it('propagates failed secure writes and allows removal without decrypting stale data', () => {
    expect(storageHelper).toContain('if (!editor.commit()) throw new IllegalStateException("Secure storage write failed");');
    expect(storageHelper).toContain('throw new IllegalStateException("Secure storage write failed", e);');
    expect(pluginBridge).toContain('call.resolve(this._remove(key));');
    expect(pluginBridge).not.toContain('if(this.has(key))');
  });
});
