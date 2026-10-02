import { describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const { logoutSession, revokeOtherSessionsForUser, signTokenPair } = require('../../src/services/refreshSessionStore');

describe('admin logout session revocation', () => {
  it('revokes only the current refresh-token family and commits before responding', async () => {
    const client = {
      query: vi.fn()
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: 'session-row', user_id: 'user-a', family_id: 'family-a' }] })
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({}),
      release: vi.fn(),
    };
    vi.spyOn(db.pool, 'connect').mockResolvedValue(client);

    const tokens = signTokenPair(
      { id: 'user-a', email: 'owner@example.com', role: 'owner', organization_id: 'org-a', token_version: 0 },
      { sessionId: 'session-a', familyId: 'family-a' }
    );

    const result = await logoutSession({ refreshToken: tokens.refreshToken, req: { headers: {} } });

    expect(result.success).toBe(true);
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE auth_refresh_sessions'),
      ['family-a', 'logout']
    );
    expect(client.query).not.toHaveBeenCalledWith(expect.stringContaining('UPDATE users'), expect.anything());
    expect(client.query).toHaveBeenLastCalledWith('COMMIT');
    expect(client.release).toHaveBeenCalledOnce();
  });

  it('revokes every other session family while preserving the current one', async () => {
    const client = {
      query: vi.fn()
        .mockResolvedValueOnce({ rows: [{ family_id: 'family-old' }] })
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({ rowCount: 2 }),
    };

    const revokedCount = await revokeOtherSessionsForUser(client, 'user-a', 'family-current');

    expect(revokedCount).toBe(2);
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('family_id <> $2'),
      ['user-a', 'family-current', 'user_revoked_other_sessions']
    );
  });
});
