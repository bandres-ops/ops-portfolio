import { beforeEach, describe, expect, it, vi } from 'vitest';

const realDb = require('../../src/config/database');
const service = require('../../src/services/uploadAccessService');

describe('upload access signatures', () => {
  const secret = 'test-upload-secret';
  const key = 'uploads/file-a1b2c3.pdf';
  const organizationId = 'org-a';

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(realDb, 'query').mockResolvedValue({ rows: [] });
  });

  it('accepts a valid short-lived signature', () => {
    const token = service.createSignedUploadToken({ key, organizationId, expiresAt: 200, secret });
    expect(service.verifySignedUploadToken(token, { key, now: 199, secret })).toMatchObject({ valid: true, organizationId });
  });

  it('rejects an expired signature', () => {
    const token = service.createSignedUploadToken({ key, organizationId, expiresAt: 200, secret });
    expect(service.verifySignedUploadToken(token, { key, now: 200, secret })).toMatchObject({ valid: false, reason: 'EXPIRED' });
  });

  it('rejects a signature used with another file', () => {
    const token = service.createSignedUploadToken({ key, organizationId, expiresAt: 200, secret });
    expect(service.verifySignedUploadToken(token, { key: 'uploads/file-b1b2c3.pdf', now: 199, secret }).valid).toBe(false);
  });

  it('does not accept a JWT-shaped query token as an upload signature', () => {
    expect(service.verifySignedUploadToken('eyJhbGciOiJIUzI1NiJ9.jwt.signature', { key, secret }).valid).toBe(false);
  });

  it('allows Org A only when the database resolves the file to Org A', async () => {
    realDb.query.mockResolvedValueOnce({ rows: [{ organization_id: 'org-a', source: 'registration' }] });
    await expect(service.canAccessUpload(key, { role: 'admin', organizationId: 'org-a' })).resolves.toBe(true);
  });

  it('denies Org A when the file belongs to Org B', async () => {
    realDb.query.mockResolvedValueOnce({ rows: [] });
    await expect(service.canAccessUpload(key, { role: 'admin', organizationId: 'org-a' })).resolves.toBe(false);
  });

  it('denies staff without an explicit file permission', async () => {
    realDb.query
      .mockResolvedValueOnce({ rows: [{ organization_id: 'org-a', event_id: 'event-a', classification: 'SENSITIVE_PRIVATE', source: 'stored_file' }] })
      .mockResolvedValueOnce({ rows: [{ permissions: { 'registrations.read': true } }] });
    await expect(service.canAccessUpload(key, { role: 'staff', id: 'staff-a', organizationId: 'org-a' })).resolves.toBe(false);
  });

  it('allows staff with explicit sensitive-file permission', async () => {
    realDb.query
      .mockResolvedValueOnce({ rows: [{ organization_id: 'org-a', event_id: 'event-a', classification: 'SENSITIVE_PRIVATE', source: 'stored_file' }] })
      .mockResolvedValueOnce({ rows: [{ permissions: { 'files.read': true, 'files.read_sensitive': true } }] });
    await expect(service.canAccessUpload(key, { role: 'staff', id: 'staff-a', organizationId: 'org-a' })).resolves.toBe(true);
  });

  it('classifies a DB-backed public asset as public', async () => {
    realDb.query.mockResolvedValueOnce({ rows: [{ organization_id: 'org-a', classification: 'PUBLIC_ASSET', source: 'stored_file' }] });
    await expect(service.isPublicBrandingUpload(key)).resolves.toBe(true);
  });

  it('resolves a public URL alias to the stored object key using bound SQL parameters', async () => {
    realDb.query.mockResolvedValueOnce({ rows: [{
      organization_id: 'org-a',
      classification: 'PUBLIC_ASSET',
      source: 'stored_file',
      object_key: 'uploads/file-cover.webp',
    }] });

    await expect(service.resolvePublicBrandingUploadKey('file-cover.webp'))
      .resolves.toBe('uploads/file-cover.webp');

    const [sql, params] = realDb.query.mock.calls[0];
    expect(sql).toContain('sf.object_key = $1');
    expect(sql).toContain("'uploads/' || regexp_replace($1, '^uploads/', '')");
    expect(sql).not.toContain('sf.object_key = SELECT');
    expect(params).toEqual(['file-cover.webp', '%/uploads/file-cover.webp%']);
  });

  it('does not classify a DB-backed private file as public', async () => {
    realDb.query.mockResolvedValueOnce({ rows: [{ organization_id: 'org-a', classification: 'SENSITIVE_PRIVATE', source: 'stored_file' }] });
    await expect(service.isPublicBrandingUpload(key)).resolves.toBe(false);
  });

  it('allows an attendee to access only their own attendee-private file', async () => {
    realDb.query.mockResolvedValueOnce({ rows: [{
      organization_id: 'org-a', attendee_id: 'attendee-a', classification: 'ATTENDEE_PRIVATE', source: 'stored_file',
    }] });
    await expect(service.canAccessUpload(key, {
      role: 'attendee', id: 'attendee-a', organizationId: 'org-a',
    })).resolves.toBe(true);
  });

  it('uses a bounded configurable TTL for private access URLs', () => {
    const previous = process.env.PRIVATE_FILE_URL_TTL_SECONDS;
    process.env.PRIVATE_FILE_URL_TTL_SECONDS = '3600';
    expect(service.getPrivateFileTtlSeconds()).toBe(900);
    if (previous === undefined) delete process.env.PRIVATE_FILE_URL_TTL_SECONDS;
    else process.env.PRIVATE_FILE_URL_TTL_SECONDS = previous;
  });
});
