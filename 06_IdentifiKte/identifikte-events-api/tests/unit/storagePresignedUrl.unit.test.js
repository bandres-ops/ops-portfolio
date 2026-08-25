import { describe, expect, it } from 'vitest';

const StorageR2Adapter = require('../../src/services/storage/StorageR2Adapter');

describe('R2 private access URLs', () => {
  it('creates a short-lived presigned GET URL without making the bucket public', async () => {
    const adapter = new StorageR2Adapter({
      bucket: 'test-private-bucket',
      endpoint: 'https://account.r2.cloudflarestorage.com',
      accessKeyId: 'test-key',
      secretAccessKey: 'test-secret',
    });

    const url = await adapter.getSignedUrl('uploads/private-document.pdf', { expiresIn: 60 });
    const parsed = new URL(url);
    expect(parsed.searchParams.get('X-Amz-Expires')).toBe('60');
    expect(parsed.pathname).toContain('private-document.pdf');
    expect(url).not.toContain('test-secret');
  });
});
