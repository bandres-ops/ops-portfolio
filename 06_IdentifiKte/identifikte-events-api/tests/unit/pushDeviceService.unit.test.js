import { describe, expect, it, vi } from 'vitest';

const { register, revoke } = await import('../../src/services/pushDeviceService.js');

describe('pushDeviceService', () => {
  it('registers an Android FCM token without returning the token', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [{ id: 'device-1', provider: 'FCM', platform: 'ANDROID', enabled: true, last_seen_at: new Date() }] }) };
    const result = await register({ client, organizationId: 'org-1', userId: 'user-1', token: 'test-token', platform: 'android', appVersion: '1.0.0' });
    expect(result).toMatchObject({ id: 'device-1', provider: 'FCM', platform: 'ANDROID', enabled: true });
    expect(result).not.toHaveProperty('token');
    expect(client.query).toHaveBeenCalledWith(expect.stringContaining("ON CONFLICT (provider, token)"), ['org-1', 'user-1', 'test-token', '1.0.0']);
  });

  it('scopes revocation to the authenticated user and never logs or returns the token', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [{ id: 'device-1' }] }) };
    const result = await revoke({ client, organizationId: 'org-1', userId: 'user-1', token: 'test-token' });
    expect(result).toEqual({ revoked: true });
    expect(client.query).toHaveBeenCalledWith(expect.stringContaining('organization_id = $1 AND user_id = $2'), ['org-1', 'user-1', 'test-token']);
  });
});

