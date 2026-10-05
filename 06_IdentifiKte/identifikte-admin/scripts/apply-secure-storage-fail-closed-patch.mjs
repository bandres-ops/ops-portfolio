import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packageJson = JSON.parse(readFileSync(resolve(projectRoot, 'node_modules/capacitor-secure-storage-plugin/package.json'), 'utf8'));
const expectedVersion = '0.13.0';
const patchPath = resolve(projectRoot, 'patches/capacitor-secure-storage-plugin+0.13.0.patch');
const helperPath = join(projectRoot, 'node_modules/capacitor-secure-storage-plugin/android/src/main/java/com/whitestein/securestorage/PasswordStorageHelper.java');
const bridgePath = join(projectRoot, 'node_modules/capacitor-secure-storage-plugin/android/src/main/java/com/whitestein/securestorage/SecureStoragePluginPlugin.java');
const definitionsPath = join(projectRoot, 'node_modules/capacitor-secure-storage-plugin/dist/esm/definitions.d.ts');

if (packageJson.name !== 'capacitor-secure-storage-plugin' || packageJson.version !== expectedVersion) {
  throw new Error(`Expected capacitor-secure-storage-plugin@${expectedVersion}; refusing to patch a different package.`);
}

const runPatch = (args, stdio = 'ignore') => spawnSync('patch', [...args, '-p1', '-i', patchPath], {
  cwd: projectRoot,
  stdio,
});

const isPatchApplied = () => {
  const helper = readFileSync(helperPath, 'utf8');
  const bridge = readFileSync(bridgePath, 'utf8');
  const definitions = readFileSync(definitionsPath, 'utf8');
  return !helper.includes('PasswordStorageHelper_SDK16')
    && helper.includes('isSecureStorageAvailable()')
    && bridge.includes('getSecureStorageStatus(PluginCall call)')
    && definitions.includes('getSecureStorageStatus(): Promise<{');
};

const normalizePluginFileLineEndings = () => {
  for (const filePath of [helperPath, bridgePath, definitionsPath]) {
    const source = readFileSync(filePath, 'utf8');
    if (source.includes('\r\n')) writeFileSync(filePath, source.replace(/\r\n/g, '\n'));
  }
};

if (isPatchApplied()) {
  console.log('Fail-closed Android secure-storage patch is already applied.');
} else {
  normalizePluginFileLineEndings();
  if (runPatch(['--dry-run', '--batch', '--forward']).status !== 0) {
    throw new Error('Secure-storage source does not match the pinned patch; refusing an ambiguous install.');
  }
  const result = runPatch(['--batch', '--forward'], 'inherit');
  if (result.status !== 0) throw new Error('Could not apply the Android secure-storage patch.');
  console.log('Applied fail-closed Android secure-storage patch.');
}
