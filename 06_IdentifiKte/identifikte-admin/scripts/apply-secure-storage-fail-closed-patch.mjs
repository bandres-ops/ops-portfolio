import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const EXPECTED_VERSION = '0.13.0';
const SOURCE_FILES = [
  'android/src/main/java/com/whitestein/securestorage/PasswordStorageHelper.java',
  'android/src/main/java/com/whitestein/securestorage/SecureStoragePluginPlugin.java',
  'dist/esm/definitions.d.ts',
];

// Hashes are over UTF-8 source with CRLF normalized to LF. This tolerates
// archive/platform line endings without accepting any other source changes.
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

const sha256Normalized = (source) => createHash('sha256')
  .update(source.replace(/\r\n/g, '\n'))
  .digest('hex');

const getSourceHashes = (paths) => paths.map((path) => sha256Normalized(readFileSync(path, 'utf8')));
const hashesMatch = (actual, expected) => actual.every((hash, index) => hash === expected[index]);

export function applySecureStorageFailClosedPatch(projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')) {
  const pluginRoot = resolve(projectRoot, 'node_modules/capacitor-secure-storage-plugin');
  const packageJson = JSON.parse(readFileSync(join(pluginRoot, 'package.json'), 'utf8'));
  const patchPath = resolve(projectRoot, 'patches/capacitor-secure-storage-plugin+0.13.0.patch');
  const sourcePaths = SOURCE_FILES.map((source) => join(pluginRoot, source));

  if (packageJson.name !== 'capacitor-secure-storage-plugin' || packageJson.version !== EXPECTED_VERSION) {
    throw new Error(`Expected capacitor-secure-storage-plugin@${EXPECTED_VERSION}; refusing to patch a different package.`);
  }

  const sourceHashes = getSourceHashes(sourcePaths);
  if (hashesMatch(sourceHashes, PATCHED_SOURCE_HASHES)) {
    console.log('Fail-closed Android secure-storage patch is already applied and verified.');
    return 'already-patched';
  }
  if (!hashesMatch(sourceHashes, PRISTINE_SOURCE_HASHES)) {
    throw new Error('Secure-storage source is neither the exact pinned pristine nor patched version; refusing an ambiguous install.');
  }

  // Normalize only after all files have matched the known pristine source.
  // Unknown and partially patched files are rejected without mutation.
  for (const path of sourcePaths) {
    const source = readFileSync(path, 'utf8');
    if (source.includes('\r\n')) writeFileSync(path, source.replace(/\r\n/g, '\n'));
  }

  const runPatch = (args, stdio = 'ignore') => spawnSync('patch', [...args, '-p1', '-i', patchPath], {
    cwd: projectRoot,
    stdio,
  });

  if (runPatch(['--dry-run', '--batch', '--forward']).status !== 0) {
    throw new Error('Secure-storage source matched the pinned pristine hashes but the pinned patch did not apply; refusing an ambiguous install.');
  }
  if (runPatch(['--batch', '--forward'], 'inherit').status !== 0) {
    throw new Error('Could not apply the Android secure-storage patch.');
  }

  if (!hashesMatch(getSourceHashes(sourcePaths), PATCHED_SOURCE_HASHES)) {
    throw new Error('Secure-storage patch result does not match the exact pinned fail-closed source.');
  }

  console.log('Applied and verified fail-closed Android secure-storage patch.');
  return 'patched';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  applySecureStorageFailClosedPatch();
}
