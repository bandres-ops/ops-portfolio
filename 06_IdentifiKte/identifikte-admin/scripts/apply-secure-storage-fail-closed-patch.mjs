import { createHash, randomUUID } from 'node:crypto';
import {
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const EXPECTED_VERSION = '0.13.0';
const SOURCE_FILES = [
  'android/src/main/java/com/whitestein/securestorage/PasswordStorageHelper.java',
  'android/src/main/java/com/whitestein/securestorage/SecureStoragePluginPlugin.java',
  'dist/esm/definitions.d.ts',
];
const PRISTINE_SOURCE_HASHES = [
  'd192036f1d1b51d13dd6177914c427054a249b1b3961de2d9e596c288713a79d',
  'be854c57de1eb2a2a49297e4cd3cb77f1c6fe38c06b776105c12878d029b82ad',
  'ea63ee5c8cf39f9528a93f32f720b7420a23e201d0da81578b7fed66301fafa0',
];
const PATCHED_SOURCE_HASHES = [
  '9e76c2547bde50b764d600a911ba65381178e0cc50992c40104cc795cdb0b79c',
  '9c0034dc72f6fe2dbd9b0aaf39168bfc6f58be810c8f0b92baa438baa44760ae',
  'fee5a42fa782ea1ea5e4779b607540f962eae3b9a933220a0991f4819039ca9c',
];
const PATCHED_SOURCE_ROOT = 'patches/capacitor-secure-storage-plugin+0.13.0';

export const sha256CanonicalSource = (source) => createHash('sha256')
  .update(source.replace(/\r\n/g, '\n'))
  .digest('hex');

const readSources = (paths) => paths.map((path) => readFileSync(path, 'utf8'));
const hashSources = (sources) => sources.map(sha256CanonicalSource);
const hashesMatch = (actual, expected) => actual.length === expected.length
  && actual.every((hash, index) => hash === expected[index]);

export function verifySecureStorageInvariants([helper, bridge, definitions]) {
  const valid = !helper.includes('PasswordStorageHelper_SDK16')
    && helper.includes('if (preferences == null || android.os.Build.VERSION.SDK_INT < 23) return;')
    && helper.includes('private PasswordStorageImpl requireSecureStorage()')
    && helper.includes('throw new IllegalStateException("Android Keystore secure storage is unavailable")')
    && helper.includes('requireSecureStorage().setData(key, data);')
    && helper.includes('return requireSecureStorage().getData(key);')
    && helper.includes('KeyStore.getInstance(KEYSTORE_PROVIDER_ANDROID_KEYSTORE)')
    && helper.includes('Cipher.ENCRYPT_MODE')
    && helper.includes('Cipher.DECRYPT_MODE')
    && helper.includes('return Base64.encodeToString(encrypted, Base64.DEFAULT);')
    && !helper.includes('Base64.encodeToString(data, Base64.DEFAULT)')
    && bridge.includes('getSecureStorageStatus(PluginCall call)')
    && definitions.includes('getSecureStorageStatus(): Promise<{');

  if (!valid) throw new Error('Pinned secure-storage source failed its fail-closed security invariant checks.');
}

function writeTemporaryFile(targetPath, content, mode) {
  const temporaryPath = `${targetPath}.${process.pid}.${randomUUID()}.tmp`;
  writeFileSync(temporaryPath, content, { flag: 'wx', mode });
  if (sha256CanonicalSource(readFileSync(temporaryPath, 'utf8')) !== sha256CanonicalSource(content.toString('utf8'))) {
    rmSync(temporaryPath, { force: true });
    throw new Error('Temporary secure-storage source failed hash verification.');
  }
  return temporaryPath;
}

function restoreOriginalSources(targetPaths, originals, modes, replacedCount) {
  const rollbackTemps = [];
  try {
    for (let index = 0; index < replacedCount; index += 1) {
      rollbackTemps[index] = writeTemporaryFile(targetPaths[index], originals[index], modes[index]);
    }
    for (let index = 0; index < replacedCount; index += 1) {
      renameSync(rollbackTemps[index], targetPaths[index]);
      rollbackTemps[index] = undefined;
    }
  } finally {
    for (const temporaryPath of rollbackTemps) {
      if (temporaryPath) rmSync(temporaryPath, { force: true });
    }
  }
}

function atomicallyReplaceSources(targetPaths, originalSources, canonicalSources) {
  const modes = targetPaths.map((path) => statSync(path).mode & 0o777);
  const temporaryPaths = [];
  let replacedCount = 0;

  try {
    for (let index = 0; index < targetPaths.length; index += 1) {
      temporaryPaths[index] = writeTemporaryFile(targetPaths[index], Buffer.from(canonicalSources[index], 'utf8'), modes[index]);
    }
    for (let index = 0; index < targetPaths.length; index += 1) {
      renameSync(temporaryPaths[index], targetPaths[index]);
      temporaryPaths[index] = undefined;
      replacedCount += 1;
    }
  } catch (error) {
    if (replacedCount > 0) restoreOriginalSources(targetPaths, originalSources, modes, replacedCount);
    throw new Error('Could not atomically install the pinned secure-storage sources; original files were restored.', { cause: error });
  } finally {
    for (const temporaryPath of temporaryPaths) {
      if (temporaryPath) rmSync(temporaryPath, { force: true });
    }
  }
}

export function applySecureStorageFailClosedPatch(projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')) {
  const pluginRoot = resolve(projectRoot, 'node_modules/capacitor-secure-storage-plugin');
  const packageJson = JSON.parse(readFileSync(join(pluginRoot, 'package.json'), 'utf8'));
  const targetPaths = SOURCE_FILES.map((source) => join(pluginRoot, source));

  if (packageJson.name !== 'capacitor-secure-storage-plugin' || packageJson.version !== EXPECTED_VERSION) {
    throw new Error(`Expected capacitor-secure-storage-plugin@${EXPECTED_VERSION}; refusing to patch a different package.`);
  }

  const installedSources = readSources(targetPaths);
  const installedHashes = hashSources(installedSources);

  if (hashesMatch(installedHashes, PATCHED_SOURCE_HASHES)) {
    verifySecureStorageInvariants(installedSources);
    console.log('Fail-closed Android secure-storage source is already canonical and verified.');
    return 'already-patched';
  }
  if (!hashesMatch(installedHashes, PRISTINE_SOURCE_HASHES)) {
    throw new Error('Secure-storage source is neither the exact pinned pristine nor patched version; refusing an ambiguous install.');
  }

  const canonicalPaths = SOURCE_FILES.map((source) => join(projectRoot, PATCHED_SOURCE_ROOT, source));
  const canonicalSources = readSources(canonicalPaths);
  if (!hashesMatch(hashSources(canonicalSources), PATCHED_SOURCE_HASHES)) {
    throw new Error('Checked-in secure-storage replacement source does not match the exact pinned patched hashes.');
  }
  verifySecureStorageInvariants(canonicalSources);

  atomicallyReplaceSources(targetPaths, installedSources.map((source) => Buffer.from(source, 'utf8')), canonicalSources);

  const verifiedSources = readSources(targetPaths);
  if (!hashesMatch(hashSources(verifiedSources), PATCHED_SOURCE_HASHES)) {
    try {
      const modes = targetPaths.map((path) => statSync(path).mode & 0o777);
      restoreOriginalSources(targetPaths, installedSources.map((source) => Buffer.from(source, 'utf8')), modes, targetPaths.length);
    } catch (rollbackError) {
      throw new Error('Installed secure-storage source failed verification and automatic rollback also failed.', { cause: rollbackError });
    }
    throw new Error('Installed secure-storage source failed exact hash verification; original files were restored.');
  }
  verifySecureStorageInvariants(verifiedSources);

  console.log('Installed and verified canonical fail-closed Android secure-storage source.');
  return 'patched';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  applySecureStorageFailClosedPatch();
}
