import { describe, expect, it, vi, beforeEach } from 'vitest';

process.env.USE_REDIS = 'true';
const redis = require('../../src/config/redis');
const {
  OAUTH_STATE_TTL_SECONDS,
  createOAuthState,
  claimOAuthState,
  completeOAuthState,
  hashState,
  stateKey,
  resultKey,
} = require('../../src/services/mercadoPagoOAuthStateStore');

describe('Mercado Pago OAuth state', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(redis.redisClient, 'isReady', 'get').mockReturnValue(true);
    redis.redisClient.set = vi.fn().mockResolvedValue('OK');
    redis.redisClient.eval = vi.fn().mockResolvedValue(JSON.stringify({ status: 'claimed' }));
  });

  it('creates a random state bound to the stable session family with a short TTL', async () => {
    const state = await createOAuthState({
      organizationId: 'org-a', userId: 'user-a', sessionFamilyId: 'family-a',
    });

    expect(state).toHaveLength(43);
    expect(redis.redisClient.set).toHaveBeenCalledWith(
      stateKey(state),
      JSON.stringify({
        organizationId: 'org-a', userId: 'user-a', sessionFamilyId: 'family-a', status: 'pending',
      }),
      { EX: OAUTH_STATE_TTL_SECONDS, NX: true },
    );
    expect(stateKey(state)).toContain(hashState(state));
    expect(stateKey(state)).not.toContain(state);
  });

  it('claims a state atomically and only sends a hash of the authorization code to Redis', async () => {
    await expect(claimOAuthState({
      state: 'valid-state', organizationId: 'org-a', userId: 'user-a',
      sessionFamilyId: 'family-a', code: 'private-code',
    })).resolves.toEqual({ status: 'claimed' });

    const [script, options] = redis.redisClient.eval.mock.calls[0];
    expect(script).toContain("payload.status = 'processing'");
    expect(options.keys).toEqual([stateKey('valid-state'), resultKey('valid-state')]);
    expect(options.arguments.slice(0, 3)).toEqual(['org-a', 'user-a', 'family-a']);
    expect(options.arguments[3]).not.toBe('private-code');
    expect(options.arguments[3]).toMatch(/^[a-f0-9]{64}$/);
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
  ])('rejects a %s state without contacting Redis', async (_label, state) => {
    await expect(claimOAuthState({
      state, organizationId: 'org-a', userId: 'user-a', sessionFamilyId: 'family-a', code: 'code',
    })).resolves.toEqual({ status: 'invalid' });
    expect(redis.redisClient.eval).not.toHaveBeenCalled();
  });

  it.each([
    ['expired', null],
    ['wrong organization', JSON.stringify({ status: 'invalid' })],
    ['replayed while processing', JSON.stringify({ status: 'processing' })],
    ['duplicate completed callback', JSON.stringify({ status: 'completed' })],
  ])('returns the atomic store result for %s state', async (_label, storeResult) => {
    redis.redisClient.eval.mockResolvedValueOnce(storeResult);
    await expect(claimOAuthState({
      state: 'state', organizationId: 'org-a', userId: 'user-a', sessionFamilyId: 'family-a', code: 'code',
    })).resolves.toEqual(storeResult ? JSON.parse(storeResult) : { status: 'invalid' });
  });

  it('completes only the matching in-progress authorization', async () => {
    redis.redisClient.eval.mockResolvedValueOnce(1);
    await expect(completeOAuthState({
      state: 'state', organizationId: 'org-a', userId: 'user-a',
      sessionFamilyId: 'family-a', code: 'code',
    })).resolves.toBe(true);

    const [script, options] = redis.redisClient.eval.mock.calls[0];
    expect(script).toContain("payload.status = 'completed'");
    expect(script).toContain("redis.call('DEL', KEYS[1])");
    expect(options.keys).toEqual([stateKey('state'), resultKey('state')]);
    expect(options.arguments[3]).not.toBe('code');
  });

  it('fails closed when Redis is unavailable', async () => {
    vi.spyOn(redis.redisClient, 'isReady', 'get').mockReturnValue(false);
    await expect(createOAuthState({ organizationId: 'org-a', userId: 'user-a' }))
      .rejects.toMatchObject({ code: 'OAUTH_STATE_STORE_UNAVAILABLE' });
    await expect(claimOAuthState({ state: 'state', code: 'code' }))
      .rejects.toMatchObject({ code: 'OAUTH_STATE_STORE_UNAVAILABLE' });
  });
});
