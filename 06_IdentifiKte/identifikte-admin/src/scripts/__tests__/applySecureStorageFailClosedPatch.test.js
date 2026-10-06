import { afterEach, describe, expect, it } from 'vitest';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  applySecureStorageFailClosedPatch,
  sha256CanonicalSource,
  verifySecureStorageInvariants,
} from '../../../scripts/apply-secure-storage-fail-closed-patch.mjs';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const sourceRoot = 'patches/capacitor-secure-storage-plugin+0.13.0';
const fixtureRoot = 'src/scripts/__tests__/fixtures/capacitor-secure-storage-plugin-0.13.0/pristine';
const relativePluginRoot = 'node_modules/capacitor-secure-storage-plugin';
const sourceFiles = [
  'android/src/main/java/com/whitestein/securestorage/PasswordStorageHelper.java',
  'android/src/main/java/com/whitestein/securestorage/SecureStoragePluginPlugin.java',
  'dist/esm/definitions.d.ts',
];
const tempRoots = [];

function createFixture(sourceKinds = sourceFiles.map(() => 'pristine')) {
  const root = mkdtempSync(join(tmpdir(), 'secure-storage-patcher-test-'));
  tempRoots.push(root);
  const pluginRoot = join(root, relativePluginRoot);
  mkdirSync(pluginRoot, { recursive: true });
  writeFileSync(join(pluginRoot, 'package.json'), JSON.stringify({
    name: 'capacitor-secure-storage-plugin',
    version: '0.13.0',
  }));

  for (let index = 0; index < sourceFiles.length; index += 1) {
    const relativePath = sourceFiles[index];
    const stateRoot = sourceKinds[index] === 'patched' ? sourceRoot : fixtureRoot;
    const target = join(pluginRoot, relativePath);
    mkdirSync(dirname(target), { recursive: true });
    cpSync(join(projectRoot, stateRoot, relativePath), target);
  }

  const canonicalRoot = join(root, sourceRoot);
  for (const relativePath of sourceFiles) {
    const target = join(canonicalRoot, relativePath);
    mkdirSync(dirname(target), { recursive: true });
    cpSync(join(projectRoot, sourceRoot, relativePath), target);
  }
  return { root, pluginRoot };
}

function readFixtureSources(pluginRoot) {
  return sourceFiles.map((relativePath) => readFileSync(join(pluginRoot, relativePath), 'utf8'));
}

function expectCanonicalPatched(fixture) {
  sourceFiles.forEach((relativePath, index) => {
    expect(readFileSync(join(fixture.pluginRoot, relativePath)))
      .toEqual(readFileSync(join(projectRoot, sourceRoot, relativePath)));
    expect(sha256CanonicalSource(readFileSync(join(fixture.pluginRoot, relativePath), 'utf8')))
      .toBe(sha256CanonicalSource(readFileSync(join(projectRoot, sourceRoot, relativePath), 'utf8')));
  });
}

afterEach(() => {
  while (tempRoots.length) {
    const root = tempRoots.pop();
    if (existsSync(root)) rmSync(root, { recursive: true, force: true });
  }
});

describe('fail-closed secure-storage patcher', () => {
  it('replaces known pristine LF source with the exact canonical patched source', () => {
    const fixture = createFixture();

    expect(applySecureStorageFailClosedPatch(fixture.root)).toBe('patched');
    expectCanonicalPatched(fixture);
  });

  it('recognizes canonical pristine hashes across CRLF representation and writes canonical LF source', () => {
    const fixture = createFixture();
    const pristineSources = readFixtureSources(fixture.pluginRoot);
    sourceFiles.forEach((relativePath, index) => {
      const target = join(fixture.pluginRoot, relativePath);
      writeFileSync(target, pristineSources[index].replace(/\n/g, '\r\n'));
      expect(sha256CanonicalSource(readFileSync(target, 'utf8')))
        .toBe(sha256CanonicalSource(pristineSources[index]));
    });

    expect(applySecureStorageFailClosedPatch(fixture.root)).toBe('patched');
    expectCanonicalPatched(fixture);
  });

  it('accepts known patched source as a true no-op', () => {
    const fixture = createFixture(sourceFiles.map(() => 'patched'));
    const before = sourceFiles.map((relativePath) => statSync(join(fixture.pluginRoot, relativePath)).ino);
    const sourcesBefore = readFixtureSources(fixture.pluginRoot);

    expect(applySecureStorageFailClosedPatch(fixture.root)).toBe('already-patched');
    expect(readFixtureSources(fixture.pluginRoot)).toEqual(sourcesBefore);
    expect(sourceFiles.map((relativePath) => statSync(join(fixture.pluginRoot, relativePath)).ino)).toEqual(before);
  });

  it('rejects unknown source without mutating it', () => {
    const fixture = createFixture();
    const helperPath = join(fixture.pluginRoot, sourceFiles[0]);
    writeFileSync(helperPath, `${readFileSync(helperPath, 'utf8')}\n// unexpected source change\n`);
    const before = sourceFiles.map((relativePath) => readFileSync(join(fixture.pluginRoot, relativePath)));

    expect(() => applySecureStorageFailClosedPatch(fixture.root)).toThrow(/neither the exact pinned pristine nor patched version/);
    sourceFiles.forEach((relativePath, index) => {
      expect(readFileSync(join(fixture.pluginRoot, relativePath))).toEqual(before[index]);
    });
  });

  it('rejects a partially patched package without mutation', () => {
    const fixture = createFixture(['pristine', 'patched', 'pristine']);
    const before = sourceFiles.map((relativePath) => readFileSync(join(fixture.pluginRoot, relativePath)));

    expect(() => applySecureStorageFailClosedPatch(fixture.root)).toThrow(/neither the exact pinned pristine nor patched version/);
    sourceFiles.forEach((relativePath, index) => {
      expect(readFileSync(join(fixture.pluginRoot, relativePath))).toEqual(before[index]);
    });
  });

  it('makes the second execution a no-op', () => {
    const fixture = createFixture();
    expect(applySecureStorageFailClosedPatch(fixture.root)).toBe('patched');
    const before = sourceFiles.map((relativePath) => statSync(join(fixture.pluginRoot, relativePath)).ino);

    expect(applySecureStorageFailClosedPatch(fixture.root)).toBe('already-patched');
    expect(sourceFiles.map((relativePath) => statSync(join(fixture.pluginRoot, relativePath)).ino)).toEqual(before);
  });

  it('requires guarded Keystore operations and ciphertext-only Base64 encoding', () => {
    const fixture = createFixture(sourceFiles.map(() => 'patched'));
    const validSources = readFixtureSources(fixture.pluginRoot);
    expect(() => verifySecureStorageInvariants(validSources)).not.toThrow();

    const insecureSources = [...validSources];
    insecureSources[0] = insecureSources[0]
      .replace('requireSecureStorage().setData(key, data);', 'passwordStorage.setData(key, data);')
      .replace('Base64.encodeToString(encrypted, Base64.DEFAULT)', 'Base64.encodeToString(data, Base64.DEFAULT)');
    expect(() => verifySecureStorageInvariants(insecureSources)).toThrow(/fail-closed security invariant checks/);
  });
});
