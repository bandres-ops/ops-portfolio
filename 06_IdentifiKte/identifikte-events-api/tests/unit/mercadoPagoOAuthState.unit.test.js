import { describe, expect, it, vi, beforeEach } from 'vitest';

const redis = require('../../src/config/redis');
redis.USE_REDIS = true;
const {
  OAUTH_STATE_TTL_SECONDS,
  createOAuthState,
  consumeOAuthState,
  hashState,
  stateKey,
} = require('../../src/services/mercadoPagoOAuthStateStore');

describe('Mercado Pago OAuth state', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(redis.redisClient, 'isReady', 'get').mockReturnValue(true);
    redis.redisClient.set = vi.fn().mockResolvedValue('OK');
    redis.redisClient.eval = vi.fn().mockResolvedValue(false);
  });

  it('creates a cryptographically random, hashed-key state with a short TTL', async () => {
    const state = await createOAuthState({ organizationId: 'org-a', userId: 'user-a', sessionId: 'sid-a' });

    expect(state).toHaveLength(43);
    expect(redis.redisClient.set).toHaveBeenCalledWith(
      stateKey(state),
      JSON.stringify({ organizationId: 'org-a', userId: 'user-a', sessionId: 'sid-a' }),
      { EX: OAUTH_STATE_TTL_SECONDS, NX: true }
    );
    expect(stateKey(state)).toContain(hashState(state));
    expect(stateKey(state)).not.toContain(state);
  });

  it('consumes a valid state atomically with organization, user and session binding', async () => {
    redis.redisClient.eval.mockResolvedValueOnce(JSON.stringify({
      organizationId: 'org-a', userId: 'user-a', sessionId: 'sid-a',
    }));

    await expect(consumeOAuthState({
      state: 'valid-state', organizationId: 'org-a', userId: 'user-a', sessionId: 'sid-a',
    })).resolves.toMatchObject({ organizationId: 'org-a' });

    expect(redis.redisClient.eval).toHaveBeenCalledWith(expect.stringContaining("redis.call('DEL'"), expect.objectContaining({
      arguments: ['org-a', 'user-a', 'sid-a'],
    }));
  });

  it.each([
    ['missing', undefined],
    ['wrong', 'wrong-state'],
    ['expired', 'expired-state'],
    ['reused', 'reused-state'],
  ])('rejects a %s state without returning a context', async (_label, state) => {
    await expect(consumeOAuthState({
      state, organizationId: 'org-a', userId: 'user-a', sessionId: 'sid-a',
    })).resolves.toBeNull();
  });

  it('fails closed when Redis is unavailable', async () => {
    vi.spyOn(redis.redisClient, 'isReady', 'get').mockReturnValue(false);
    await expect(createOAuthState({ organizationId: 'org-a', userId: 'user-a' }))
      .rejects.toMatchObject({ code: 'OAUTH_STATE_STORE_UNAVAILABLE' });
  });
});
