import { describe, expect, it, vi } from 'vitest';
import participantIdentityService from '../../src/services/participantIdentityService.js';

const { createParticipantProfile } = participantIdentityService;

describe('participantIdentityService', () => {
  it('creates a fresh identity when no verified continuity proof is supplied', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'identity-1' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'profile-1', participant_identity_id: 'identity-1' }] });

    await createParticipantProfile({
      client: { query },
      organizationId: 'org-1',
      fullName: 'María Pérez',
      email: 'maria@example.com',
      phone: '+541100000000',
    });

    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0][0]).toContain('INSERT INTO participant_identities');
    expect(query.mock.calls[0][0]).not.toContain('WHERE email');
    expect(query.mock.calls[1][1]).toEqual([
      'org-1', 'identity-1', 'María Pérez', 'maria@example.com', '+541100000000',
    ]);
  });

  it('accepts a previously verified identity only as an internal service input', async () => {
    const query = vi.fn().mockResolvedValueOnce({
      rows: [{ id: 'profile-1', participant_identity_id: 'verified-identity' }],
    });

    const profile = await createParticipantProfile({
      client: { query },
      organizationId: 'org-2',
      fullName: 'María Pérez',
      verifiedIdentityId: 'verified-identity',
    });

    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][1]).toEqual(['org-2', 'verified-identity', 'María Pérez', null, null]);
    expect(profile.participant_identity_id).toBe('verified-identity');
  });

  it('keeps unverified same-contact submissions as separate identities across organizations', async () => {
    let identityNumber = 0;
    let profileNumber = 0;
    const query = vi.fn(async (sql) => {
      if (sql.includes('INSERT INTO participant_identities')) {
        identityNumber++;
        return { rows: [{ id: `identity-${identityNumber}` }] };
      }
      profileNumber++;
      return { rows: [{ id: `profile-${profileNumber}` }] };
    });

    await createParticipantProfile({
      client: { query }, organizationId: 'org-1', fullName: 'Juan Pérez', email: 'shared@example.com',
    });
    await createParticipantProfile({
      client: { query }, organizationId: 'org-2', fullName: 'Juan Pérez', email: 'shared@example.com',
    });

    expect(query.mock.calls.filter(([sql]) => sql.includes('INSERT INTO participant_identities'))).toHaveLength(2);
    expect(query.mock.calls.filter(([sql]) => sql.includes('INSERT INTO organization_participant_profiles')).map(([, params]) => params[0]))
      .toEqual(['org-1', 'org-2']);
  });

  it('requires an organization, name, and database client', async () => {
    await expect(createParticipantProfile({ fullName: 'Persona' })).rejects.toThrow('Database client is required');
    await expect(createParticipantProfile({ client: { query: vi.fn() }, fullName: 'Persona' }))
      .rejects.toThrow('Organization is required');
    await expect(createParticipantProfile({ client: { query: vi.fn() }, organizationId: 'org-1' }))
      .rejects.toThrow('Participant name is required');
  });
});
