import { describe, expect, it } from 'vitest';

const { sanitizeEvent, sanitizeUrl } = require('../../src/config/sentry');
const { redactUrl } = require('../../src/middleware/requestLogger');

describe('production observability sanitization', () => {
  it('redacts signed URLs before logging or sending to Sentry', () => {
    const signed = '/api/uploads/file?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=secret';
    expect(redactUrl(signed)).toBe('/api/uploads/file?query=[REDACTED]');
    expect(sanitizeUrl(`https://api.example.test${signed}`)).toBe('https://api.example.test/api/uploads/file?query=[REDACTED]');
  });

  it('removes request bodies, authentication material, and user PII from Sentry events', () => {
    const event = sanitizeEvent({
      request: {
        url: 'https://api.example.test/api/auth/reset',
        data: { password: 'never-send', token: 'never-send' },
        headers: { authorization: 'Bearer secret', 'x-request-id': 'req-1' },
      },
      user: { id: 'user-1', email: 'person@example.test', role: 'owner' },
      extra: { signedUrl: 'https://r2.example.test/object?X-Amz-Signature=secret' },
    });

    expect(event.request.data).toBeUndefined();
    expect(event.request.headers.authorization).toBe('[REDACTED]');
    expect(event.user.email).toBeUndefined();
    expect(event.user.role).toBe('owner');
    expect(event.extra.signedUrl).toBe('[REDACTED]');
  });
});
