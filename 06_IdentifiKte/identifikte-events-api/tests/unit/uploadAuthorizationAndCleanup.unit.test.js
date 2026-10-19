import { afterEach, beforeAll, afterAll, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';

const require = createRequire(import.meta.url);
const fs = require('node:fs/promises');
const path = require('node:path');
const { createPublicUploadAuthorization } = require('../../src/controllers/publicController');
const router = require('../../src/routes/public');
const StorageFactory = require('../../src/services/storage/StorageFactory');
const StorageLocalAdapter = require('../../src/services/storage/StorageLocalAdapter');
const { uploadToCloud } = require('../../src/middleware/upload');
const { createTestStorageDirectory, removeTestStorageDirectory } = require('../testStorage');

let root;
afterEach(() => StorageFactory.reset());
beforeAll(() => { root = createTestStorageDirectory(); });
afterAll(async () => { await removeTestStorageDirectory(root); });

describe('upload authorization and rollback', () => {
  it('rejects an event without FILE_UPLOADS before the next upload middleware', async () => {
    const resolveEvent = vi.fn().mockResolvedValue({ id: 'event-test', entitlements: { fileUploads: false } });
    const storage = { upload: vi.fn(), delete: vi.fn() };
    StorageFactory.setInstance(storage);
    const next = vi.fn();
    const middleware = createPublicUploadAuthorization(resolveEvent);
    await middleware({ params: { slug: 'event-test' } }, {}, next);
    expect(resolveEvent).toHaveBeenCalledWith('event-test', { includeFinished: true });
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403, code: 'PLAN_LIMIT_EXCEEDED' }));
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('places public entitlement authorization before Multer and storage', () => {
    const route = router.stack.find((layer) => layer.route?.path === '/events/:slug/upload').route;
    const handlers = route.stack.map((layer) => layer.handle);
    const { authorizePublicUpload, ensurePublicUploadEventOpen } = require('../../src/controllers/publicController');
    const { validateMagicBytes, uploadToCloud } = require('../../src/middleware/upload');
    const authIndex = handlers.indexOf(authorizePublicUpload);
    expect(authIndex).toBe(1);
    expect(handlers[authIndex + 2]).toBe(validateMagicBytes);
    expect(handlers[authIndex + 3]).toBe(ensurePublicUploadEventOpen);
    expect(handlers[authIndex + 4]).toBe(uploadToCloud);
  });

  it('rechecks event closure after multipart parsing and before storage upload', () => {
    const route = router.stack.find((layer) => layer.route?.path === '/events/:slug/upload').route;
    const handlers = route.stack.map((layer) => layer.handle);
    const { ensurePublicUploadEventOpen } = require('../../src/controllers/publicController');
    const openCheckIndex = handlers.indexOf(ensurePublicUploadEventOpen);
    expect(openCheckIndex).toBeGreaterThan(0);
    expect(handlers[openCheckIndex + 1]).toBe(uploadToCloud);
  });

  it('deletes a local object created by the request when downstream persistence fails', async () => {
    const filePath = path.join(root, 'local-temp.png');
    await fs.writeFile(filePath, 'safe test bytes');
    const storageRoot = path.join(root, 'local-storage');
    const adapter = new StorageLocalAdapter({ baseDir: storageRoot });
    StorageFactory.setInstance(adapter);
    const req = { file: { path: filePath, filename: 'local-test.png' } };
    const res = new EventEmitter();
    const next = vi.fn();
    await uploadToCloud(req, res, next);
    expect(next).toHaveBeenCalledWith();
    expect(await fs.stat(filePath).catch(() => null)).toBeNull();
    expect(await fs.stat(path.join(storageRoot, 'local-test.png')).then(() => true)).toBe(true);
    res.emit('finish');
    await new Promise((resolve) => setImmediate(resolve));
    expect(await fs.stat(path.join(storageRoot, 'local-test.png')).catch(() => null)).toBeNull();
  });

  it('deletes a remote object on downstream failure and retains one marked persisted', async () => {
    const adapter = { upload: vi.fn(async (_file, key) => key), delete: vi.fn(async () => {}) };
    StorageFactory.setInstance(adapter);
    const makeRequest = () => ({ file: { path: path.join(root, `remote-${Math.random()}`), filename: 'remote-test.png' } });
    const failedReq = makeRequest();
    await fs.writeFile(failedReq.file.path, 'safe test bytes');
    const failedRes = new EventEmitter();
    await uploadToCloud(failedReq, failedRes, vi.fn());
    failedRes.emit('finish');
    await new Promise((resolve) => setImmediate(resolve));
    expect(adapter.delete).toHaveBeenCalledTimes(1);

    const keptReq = makeRequest();
    await fs.writeFile(keptReq.file.path, 'safe test bytes');
    const keptRes = new EventEmitter();
    await uploadToCloud(keptReq, keptRes, vi.fn());
    keptReq.file.storagePersisted = true;
    keptRes.emit('finish');
    await new Promise((resolve) => setImmediate(resolve));
    expect(adapter.delete).toHaveBeenCalledTimes(1);
  });

  it('does not overwrite an existing local object when a generated key collides', async () => {
    const storageRoot = path.join(root, 'collision-storage');
    const adapter = new StorageLocalAdapter({ baseDir: storageRoot });
    const source = path.join(root, 'collision-source');
    await fs.writeFile(source, 'new content');
    await fs.writeFile(path.join(storageRoot, 'collision.png'), 'preexisting content');
    await expect(adapter.upload({ path: source }, 'uploads/collision.png')).rejects.toMatchObject({ code: 'EEXIST' });
    await expect(fs.readFile(path.join(storageRoot, 'collision.png'), 'utf8')).resolves.toBe('preexisting content');
  });
});
