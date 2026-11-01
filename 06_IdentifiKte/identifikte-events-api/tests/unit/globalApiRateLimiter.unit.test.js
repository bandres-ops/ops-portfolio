import express from 'express';
import request from 'supertest';
import { afterEach, describe, it, vi } from 'vitest';

const loadLimiters = async (globalLimit) => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('USE_REDIS', 'false');
  vi.stubEnv('API_REQUESTS_PER_IP_PER_MINUTE', String(globalLimit));
  vi.resetModules();
  const module = await import('../../src/middleware/rateLimiters.js');
  return module.default || module;
};

const buildApp = ({ apiRateLimiter, adminApiRateLimiter = null }) => {
  const app = express();
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    // This represents requireAuth's server-side result. No client-provided
    // role or identity header is copied into req.user.
    if (req.path === '/staff') req.user = { id: 'staff-1', role: 'staff' };
    if (req.path === '/user') req.user = { id: 'user-1', role: 'admin' };
    next();
  });
  app.use(apiRateLimiter);
  if (adminApiRateLimiter) app.use(adminApiRateLimiter);
  app.get(['/public', '/staff', '/user'], (req, res) => res.json({ ok: true }));
  return app;
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('global API rate-limit staff exemption', () => {
  it('exempts only verified staff while visitors and ordinary users share the IP bucket', async () => {
    const { apiRateLimiter } = await loadLimiters(2);
    const app = buildApp({ apiRateLimiter });
    const ip = '198.51.100.20';

    await request(app).get('/public').set('X-Forwarded-For', ip).expect(200);
    await request(app).get('/user').set('X-Forwarded-For', ip).expect(200);
    await request(app).get('/staff').set('X-Forwarded-For', ip).expect(200);

    await request(app).get('/public').set('X-Forwarded-For', ip).expect(429);
    await request(app).get('/public')
      .set('X-Forwarded-For', ip)
      .set('Authorization', 'Bearer invalid-session')
      .expect(429);
    await request(app).get('/public')
      .set('X-Forwarded-For', ip)
      .set('X-User-Role', 'staff')
      .set('X-User-Id', 'staff-1')
      .expect(429);
  });

  it('trusts one proxy hop and ignores spoofed addresses prepended to the chain', async () => {
    const { apiRateLimiter } = await loadLimiters(1);
    const app = buildApp({ apiRateLimiter });

    await request(app).get('/public')
      .set('X-Forwarded-For', '203.0.113.99, 198.51.100.30')
      .expect(200);
    await request(app).get('/public')
      .set('X-Forwarded-For', '192.0.2.77, 198.51.100.30')
      .expect(429);
    await request(app).get('/public')
      .set('X-Forwarded-For', '192.0.2.77, 198.51.100.31')
      .expect(200);
  });

  it('keeps the authenticated per-user limiter active for exempt staff', async () => {
    const { apiRateLimiter, adminApiRateLimiter } = await loadLimiters(1);
    const app = buildApp({ apiRateLimiter, adminApiRateLimiter });

    for (let index = 0; index < 300; index += 1) {
      await request(app).get('/staff').set('X-Forwarded-For', '198.51.100.40').expect(200);
    }
    await request(app).get('/staff').set('X-Forwarded-For', '198.51.100.40').expect(429);
  });
});
