'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TEMP_ROOT = path.resolve(os.tmpdir());
const TEST_STORAGE_PREFIX = 'identifikte-test-storage-';
const projectUploadsRoot = path.resolve(__dirname, '..', 'uploads');

const assertSafeStorageRoot = (candidate) => {
  if (typeof candidate !== 'string' || candidate.trim() === '') {
    throw new Error('Refusing cleanup: test storage path must be a non-empty string');
  }

  const resolved = path.resolve(candidate);
  const parsed = path.parse(resolved);
  const parent = path.dirname(resolved);
  const base = path.basename(resolved);
  if (resolved !== candidate || resolved === parsed.root || resolved === process.cwd()
    || resolved === projectUploadsRoot || resolved.startsWith(`${projectUploadsRoot}${path.sep}`)
    || parent !== TEMP_ROOT || !base.startsWith(TEST_STORAGE_PREFIX)) {
    throw new Error('Refusing cleanup: path is outside the dedicated IdentifiKte test-storage directory');
  }

  let stat;
  try {
    stat = fs.lstatSync(resolved);
  } catch (error) {
    if (error.code === 'ENOENT') return resolved;
    throw error;
  }
  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error('Refusing cleanup: test-storage root must be a real directory, not a symlink');
  }

  const actual = fs.realpathSync(resolved);
  if (actual !== resolved || path.dirname(actual) !== TEMP_ROOT) {
    throw new Error('Refusing cleanup: test-storage root resolves outside the dedicated temporary directory');
  }
  return resolved;
};

const createTestStorageDirectory = () => fs.mkdtempSync(path.join(TEMP_ROOT, TEST_STORAGE_PREFIX));

const clearTestQrDirectory = async (storageRoot) => {
  const safeRoot = assertSafeStorageRoot(storageRoot);
  const qrDirectory = path.join(safeRoot, 'qr-codes');
  if (path.dirname(qrDirectory) !== safeRoot) {
    throw new Error('Refusing cleanup: QR directory escaped test-storage root');
  }
  try {
    const stat = await fs.promises.lstat(qrDirectory);
    if (!stat.isDirectory() || stat.isSymbolicLink()) {
      throw new Error('Refusing cleanup: QR target must be a real directory');
    }
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  await fs.promises.rm(qrDirectory, { recursive: true, force: false });
};

const removeTestStorageDirectory = async (storageRoot) => {
  const safeRoot = assertSafeStorageRoot(storageRoot);
  try {
    await fs.promises.rm(safeRoot, { recursive: true, force: false });
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
};

module.exports = {
  assertSafeStorageRoot,
  createTestStorageDirectory,
  clearTestQrDirectory,
  removeTestStorageDirectory,
};
