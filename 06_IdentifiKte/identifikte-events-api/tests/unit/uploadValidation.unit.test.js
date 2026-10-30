import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');
const { validateUploadContent, validateImageUpload, MAX_UPLOAD_BYTES } = require('../../src/middleware/upload');
const { createTestStorageDirectory, removeTestStorageDirectory } = require('../testStorage');

let root;
const put = async (name, mimetype, buffer) => {
  const filePath = path.join(root, name);
  await fs.writeFile(filePath, buffer);
  return { path: filePath, originalname: name, mimetype, size: buffer.length };
};
const validPdf = () => {
  let text = '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n';
  const xrefOffset = Buffer.byteLength(text);
  text += `xref\n0 2\n0000000000 65535 f \n0000000009 00000 n \ntrailer\n<< /Size 2 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(text, 'latin1');
};

beforeAll(() => { root = createTestStorageDirectory(); });
afterAll(async () => { await removeTestStorageDirectory(root); });

describe('uploaded content validation', () => {
  it.each(['jpeg', 'png', 'webp'])('decodes a valid %s image', async (format) => {
    const buffer = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#15a4af' } }).toFormat(format).toBuffer();
    const mime = `image/${format}`;
    const extension = format === 'jpeg' ? 'jpg' : format;
    await expect(validateUploadContent(await put(`fixture.${extension}`, mime, buffer))).resolves.toBeUndefined();
  });

  it('decodes AVIF images as well as HEIC-family formats', async () => {
    const buffer = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#15a4af' } }).avif().toBuffer();
    await expect(validateUploadContent(await put('fixture.avif', 'image/avif', buffer))).resolves.toBeUndefined();
  });

  it('accepts a real GIF and rejects truncated or forged image data', async () => {
    const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64');
    await expect(validateUploadContent(await put('tiny.gif', 'image/gif', gif))).resolves.toBeUndefined();
    await expect(validateUploadContent(await put('broken.jpg', 'image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0x00])))).rejects.toMatchObject({ code: 'INVALID_FILE_CONTENT' });
    await expect(validateUploadContent(await put('forged.png', 'image/png', Buffer.from([0x89, 0x50, 0x4e, 0x47])))).rejects.toMatchObject({ code: 'INVALID_FILE_CONTENT' });
  });

  it('rejects arbitrary RIFF data and mismatched MIME/extension', async () => {
    await expect(validateUploadContent(await put('fake.webp', 'image/webp', Buffer.from('RIFF0000')))).rejects.toMatchObject({ code: 'INVALID_FILE_CONTENT' });
    const png = await sharp({ create: { width: 1, height: 1, channels: 3, background: '#fff' } }).png().toBuffer();
    await expect(validateUploadContent(await put('wrong.jpg', 'image/jpeg', png))).rejects.toMatchObject({ code: 'INVALID_FILE_CONTENT' });
  });

  it('accepts a structurally complete PDF but rejects a prefix-only or truncated PDF', async () => {
    await expect(validateUploadContent(await put('valid.pdf', 'application/pdf', validPdf()))).resolves.toBeUndefined();
    await expect(validateUploadContent(await put('prefix.pdf', 'application/pdf', Buffer.from('%PDF-1.7')))).rejects.toMatchObject({ code: 'INVALID_FILE_CONTENT' });
  });

  it('keeps logo uploads image-only and removes rejected temporary files', async () => {
    const file = await put('logo.pdf', 'application/pdf', validPdf());
    const next = vi.fn();
    await validateImageUpload({ file }, {}, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: 'INVALID_FILE_TYPE' }));
    await expect(fs.stat(file.path)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('rejects oversized and unsupported files', async () => {
    await expect(validateUploadContent(await put('large.png', 'image/png', Buffer.alloc(MAX_UPLOAD_BYTES + 1)))).rejects.toMatchObject({ code: 'INVALID_FILE_CONTENT' });
    await expect(validateUploadContent(await put('image.svg', 'image/svg+xml', Buffer.from('<svg/>')))).rejects.toMatchObject({ code: 'INVALID_FILE_CONTENT' });
  });
});
