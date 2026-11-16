import { createRequire } from 'node:module';
import { Readable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
const require = createRequire(import.meta.url);
const { getOrganizationLogoDataUri, legacyPublicUrl } = require('../../src/services/cardLogoService');
const StorageFactory = require('../../src/services/storage/StorageFactory');
const origin = 'https://pub-' + 'a'.repeat(32) + '.r2.dev';
const url = origin + '/uploads/file-123456-123.jpeg';
const storage = { getPublicUrl: key => origin + '/' + key, getStream: vi.fn() };
const database = rows => ({ withTenantTransaction: async (_org, fn) => fn({ query: async () => ({ rows }) }) });
describe('organization logo embedding', () => {
  it('embeds legacy public logos without a stored_files entry and preserves image resolution', async () => {
    const raw = await sharp({ create: { width: 900, height: 900, channels: 3, background: '#07513f' } }).jpeg().toBuffer();
    const fetchImage = vi.fn(async () => Readable.from([raw]));
    const result = await getOrganizationLogoDataUri({ organizationId: 'org', branding: { logo_url: url }, storage, database: database([]), fetchImage });
    expect(fetchImage).toHaveBeenCalledWith(url);
    expect(legacyPublicUrl(url, null)).toBe(url);
    const metadata = await sharp(Buffer.from(result.split(',')[1], 'base64')).metadata();
    expect(metadata).toMatchObject({ width: 900, height: 900, format: 'png' });
  });
  it('uses the same provider inference as uploads instead of incorrectly defaulting R2 to local', () => {
    expect(StorageFactory.resolveProvider({ STORAGE_BUCKET: 'bucket', STORAGE_ENDPOINT: 'https://account.r2.cloudflarestorage.com' })).toBe('r2');
    expect(StorageFactory.resolveProvider({ STORAGE_PROVIDER: ' S3 ' })).toBe('s3');
    expect(StorageFactory.resolveProvider({})).toBe('local');
  });
  it('rejects arbitrary origins, private paths, redirects and malformed logo URLs before retrieval', async () => {
    for (const candidate of ['http://127.0.0.1/logo.jpeg', origin + '/private/receipt.jpeg', origin + '/uploads/../private/file.jpeg', url + '?token=secret', 'https://evil.example/uploads/file-123-456.jpeg', 'https://user:pass@' + origin.slice(8) + '/uploads/file-123-456.jpeg']) expect(legacyPublicUrl(candidate, storage)).toBeNull();
    const fetchImage = vi.fn();
    await expect(getOrganizationLogoDataUri({ organizationId: 'org', branding: { logo_url: 'http://127.0.0.1/logo.jpeg' }, storage, database: database([]), fetchImage })).rejects.toMatchObject({ code: 'CARD_PRINT_LOGO_UNAVAILABLE' });
    expect(fetchImage).not.toHaveBeenCalled();
  });
  it('reports an unavailable configured logo instead of creating a silently incomplete PDF', async () => {
    await expect(getOrganizationLogoDataUri({ organizationId: 'org', branding: { logo_url: url }, storage, database: database([]), fetchImage: async () => { throw new Error('unavailable'); } })).rejects.toMatchObject({ code: 'CARD_PRINT_LOGO_UNAVAILABLE' });
  });
});
