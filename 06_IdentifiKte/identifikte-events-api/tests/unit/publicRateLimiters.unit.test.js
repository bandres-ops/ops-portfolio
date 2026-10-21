import { afterEach, describe, expect, it, vi } from 'vitest';

const sendToLimiter = async (limiter, { ip = '127.0.0.1', path = '/' } = {}) => {
  let status = 200;
  const request = {
    app: { get: () => false },
    headers: {},
    ip,
    method: 'GET',
    originalUrl: path,
    socket: { remoteAddress: ip },
  };
  const response = {
    headersSent: false,
    setHeader() {},
    status(code) { status = code; return this; },
    json() { return this; },
  };
  await limiter(request, response, () => {});
  return status;
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('public lookup rate limiters', () => {
  it('enforces dedicated in-memory limits without Redis', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('USE_REDIS', 'false');
    vi.resetModules();

    const rateLimitersModule = await import('../../src/middleware/rateLimiters.js');
    const { checkEmailRateLimiter, couponValidationRateLimiter } = rateLimitersModule.default || rateLimitersModule;

    const email = [];
    for (let index = 0; index < 11; index += 1) email.push(await sendToLimiter(checkEmailRateLimiter, { path: '/check-email' }));
    const coupon = [];
    for (let index = 0; index < 21; index += 1) coupon.push(await sendToLimiter(couponValidationRateLimiter, { path: '/coupon' }));

    expect({
      emailLast: email.at(-1), emailSuccesses: email.filter((status) => status === 200).length,
      couponLast: coupon.at(-1), couponSuccesses: coupon.filter((status) => status === 200).length,
    }).toEqual({ emailLast: 429, emailSuccesses: 10, couponLast: 429, couponSuccesses: 20 });
  });
});
