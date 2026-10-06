import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applySecureStorageFailClosedPatch } from '../../../scripts/apply-secure-storage-fail-closed-patch.mjs';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const pluginRelativeRoot = 'node_modules/capacitor-secure-storage-plugin';
const sourceFiles = [
  'android/src/main/java/com/whitestein/securestorage/PasswordStorageHelper.java',
  'android/src/main/java/com/whitestein/securestorage/SecureStoragePluginPlugin.java',
  'dist/esm/definitions.d.ts',
];
const tempRoots = [];
let patchedSnapshot;

function createFixture() {
  const root = mkdtempSync(join(tmpdir(), 'secure-storage-patcher-test-'));
  tempRoots.push(root);
  const pluginRoot = join(root, pluginRelativeRoot);
  mkdirSync(pluginRoot, { recursive: true });
  cpSync(join(projectRoot, 'node_modules/capacitor-secure-storage-plugin/package.json'), join(pluginRoot, 'package.json'));
  for (const relativePath of sourceFiles) {
    const destination = join(pluginRoot, relativePath);
    mkdirSync(dirname(destination), { recursive: true });
    cpSync(join(projectRoot, pluginRelativeRoot, relativePath), destination);
  }
  const patchesDir = join(root, 'patches');
  mkdirSync(patchesDir, { recursive: true });
  cpSync(
    join(projectRoot, 'patches/capacitor-secure-storage-plugin+0.13.0.patch'),
    join(patchesDir, 'capacitor-secure-storage-plugin+0.13.0.patch'),
  );
  return { root, pluginRoot };
}

function reversePatch(root) {
  const result = spawnSync('patch', [
    '--batch', '--reverse', '-p1', '-i',
    join(root, 'patches/capacitor-secure-storage-plugin+0.13.0.patch'),
  ], { cwd: root, encoding: 'utf8' });
  expect(result.status, result.stderr || result.stdout).toBe(0);
}

function snapshot(pluginRoot) {
  return sourceFiles.map((relativePath) => readFileSync(join(pluginRoot, relativePath)));
}

function expectSnapshot(pluginRoot, expected) {
  sourceFiles.forEach((relativePath, index) => {
    expect(readFileSync(join(pluginRoot, relativePath))).toEqual(expected[index]);
  });
}

beforeAll(() => {
  const fixture = createFixture();
  patchedSnapshot = snapshot(fixture.pluginRoot);
});

afterEach(() => {
  while (tempRoots.length) {
    const root = tempRoots.pop();
    if (existsSync(root)) rmSync(root, { recursive: true, force: true });
  }
});

describe('fail-closed secure-storage patcher', () => {
  it('patches the exact pristine package and verifies the complete result', () => {
    const fixture = createFixture();
    reversePatch(fixture.root);

    expect(applySecureStorageFailClosedPatch(fixture.root)).toBe('patched');
    expectSnapshot(fixture.pluginRoot, patchedSnapshot);
  });

  it('accepts the exact patched package as a no-op without mutation', () => {
    const fixture = createFixture();
    const before = snapshot(fixture.pluginRoot);

    expect(applySecureStorageFailClosedPatch(fixture.root)).toBe('already-patched');
    expectSnapshot(fixture.pluginRoot, before);
  });

  it('rejects an unknown source without mutating it', () => {
    const fixture = createFixture();
    const helperPath = join(fixture.pluginRoot, sourceFiles[0]);
    writeFileSync(helperPath, `${readFileSync(helperPath, 'utf8')}\n// unexpected source change\n`);
    const before = snapshot(fixture.pluginRoot);

    expect(() => applySecureStorageFailClosedPatch(fixture.root)).toThrow(/neither the exact pinned pristine nor patched version/);
    expectSnapshot(fixture.pluginRoot, before);
  });

  it('rejects a partially patched package without mutating it', () => {
    const fixture = createFixture();
    reversePatch(fixture.root);
    cpSync(join(projectRoot, pluginRelativeRoot, sourceFiles[1]), join(fixture.pluginRoot, sourceFiles[1]));
    cpSync(join(projectRoot, pluginRelativeRoot, sourceFiles[2]), join(fixture.pluginRoot, sourceFiles[2]));
    const before = snapshot(fixture.pluginRoot);

    expect(() => applySecureStorageFailClosedPatch(fixture.root)).toThrow(/neither the exact pinned pristine nor patched version/);
    expectSnapshot(fixture.pluginRoot, before);
  });
});
