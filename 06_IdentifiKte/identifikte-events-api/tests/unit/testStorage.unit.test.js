import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const {
  assertSafeStorageRoot,
  createTestStorageDirectory,
  clearTestQrDirectory,
  removeTestStorageDirectory,
} = require('../testStorage');

describe('isolated test-storage cleanup', () => {
  it('clears only QR artifacts within its dedicated temporary root', async () => {
    const root = createTestStorageDirectory();
    try {
      const qrDirectory = path.join(root, 'qr-codes');
      await fs.mkdir(qrDirectory);
      await fs.writeFile(path.join(qrDirectory, 'fixture.png'), 'test QR');
      await fs.writeFile(path.join(root, 'keep.txt'), 'still inside the test root');

      await clearTestQrDirectory(root);

      await expect(fs.access(qrDirectory)).rejects.toMatchObject({ code: 'ENOENT' });
      await expect(fs.readFile(path.join(root, 'keep.txt'), 'utf8')).resolves.toBe('still inside the test root');
    } finally {
      await removeTestStorageDirectory(root);
    }
    await expect(fs.access(root)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('rejects empty, root, cwd, project uploads, and unexpected paths', () => {
    const projectUploads = path.resolve(__dirname, '../../uploads');
    for (const unsafePath of ['', path.parse(process.cwd()).root, process.cwd(), projectUploads, path.join(os.tmpdir(), 'unexpected-test-path')]) {
      expect(() => assertSafeStorageRoot(unsafePath)).toThrow(/Refusing cleanup/);
    }
  });

  it('refuses symlink roots without touching their targets', async () => {
    const target = createTestStorageDirectory();
    const link = path.join(os.tmpdir(), `identifikte-test-storage-link-${process.pid}-${Date.now()}`);
    try {
      await fs.symlink(target, link, 'dir');
      expect(() => assertSafeStorageRoot(link)).toThrow(/symlink/);
      await expect(fs.access(target)).resolves.toBeUndefined();
    } finally {
      await fs.unlink(link).catch((error) => { if (error.code !== 'ENOENT') throw error; });
      await removeTestStorageDirectory(target);
    }
  });
});
