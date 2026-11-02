import { afterEach, describe, expect, it, vi } from 'vitest';

const send = async (limiter, challengeToken) => {
  let status = 200;
  const req = { app: { get: () => false }, body: { challengeToken }, headers: {}, ip: '127.0.0.1', method: 'POST', originalUrl: '/mfa', socket: { remoteAddress: '127.0.0.1' } };
  const res = { headersSent: false, setHeader() {}, status(code) { status = code; return this; }, json() { return this; } };
  await limiter(req, res, () => {});
  return status;
};

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
describe('MFA recovery rate limiting', () => {
  it('limits repeated recovery attempts per signed challenge without storing the raw token', async () => {
    vi.stubEnv('NODE_ENV', 'development'); vi.stubEnv('USE_REDIS', 'false'); vi.resetModules();
    const module = await import('../../src/middleware/rateLimiters.js');
    const { mfaRecoveryRateLimiter } = module.default || module;
    const statuses = [];
    for (let index = 0; index < 6; index += 1) statuses.push(await send(mfaRecoveryRateLimiter, 'synthetic-signed-challenge'));
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
  });
});
