import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const db = require('../../src/config/database');
const { ALLOWED_MIMES, MAX_FILES_PER_INCIDENT, isAllowedEvidenceMime, listEvidence, addEvidence } = require('../../src/services/incidentEvidenceService');

afterEach(() => vi.restoreAllMocks());

describe('incident evidence policy', () => {
  it('accepts only safe image and PDF MIME types', () => {
    expect(ALLOWED_MIMES).toEqual(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
    expect(isAllowedEvidenceMime('image/png')).toBe(true);
    expect(isAllowedEvidenceMime('image/svg+xml')).toBe(false);
    expect(isAllowedEvidenceMime('application/javascript')).toBe(false);
  });

  it('limits the number of attachments per incident', () => {
    expect(MAX_FILES_PER_INCIDENT).toBe(10);
  });

  it('allows staff to read evidence for an incident they created', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'incident-1', status: 'OPEN', created_by: 'staff-1', assigned_staff_id: null }] })
      .mockResolvedValueOnce({ rows: [] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_organizationId, callback) => callback({ query }));

    await expect(listEvidence({
      organizationId: 'org-1',
      eventId: 'event-1',
      incidentId: 'incident-1',
      actorScope: 'staff',
      actorId: 'staff-1',
      actorStaffId: 'staff-1',
      permissions: { 'incident.view': true },
    })).resolves.toEqual({ items: [] });
  });

  it('denies staff evidence access for an unrelated incident', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [{ id: 'incident-1', status: 'OPEN', created_by: 'staff-2', assigned_staff_id: 'staff-3' }] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_organizationId, callback) => callback({ query }));

    await expect(listEvidence({
      organizationId: 'org-1',
      eventId: 'event-1',
      incidentId: 'incident-1',
      actorScope: 'staff',
      actorId: 'staff-1',
      actorStaffId: 'staff-1',
      permissions: { 'incident.view': true },
    })).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });

  it('requires incident.update_own before staff can attach evidence', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [{ id: 'incident-1', status: 'OPEN', created_by: 'staff-1', assigned_staff_id: null }] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_organizationId, callback) => callback({ query }));

    await expect(addEvidence({
      organizationId: 'org-1',
      eventId: 'event-1',
      incidentId: 'incident-1',
      actorScope: 'staff',
      actorId: 'staff-1',
      actorStaffId: 'staff-1',
      permissions: { 'incident.view': true },
      file: { storageKey: 'private/key', storageProvider: 'local', mimetype: 'image/png', size: 12 },
    })).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });
});
