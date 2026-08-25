import { describe, expect, it, vi } from 'vitest';

const { validateOrigin } = await import('../../src/middleware/csrf.js');

const request = (headers = {}, method = 'POST') => ({ method, headers });

describe('CSRF origin validation', () => {
  it('allows an allowed browser origin', () => {
    const next = vi.fn();
    validateOrigin(request({ origin: 'http://localhost:5173' }), {}, next);
    expect(next).toHaveBeenCalledWith();
  });

  it('rejects an external origin', () => {
    const next = vi.fn();
    validateOrigin(request({ origin: 'https://evil.example' }), {}, next);
    expect(next.mock.calls[0][0].code).toBe('CSRF_ORIGIN_NOT_ALLOWED');
  });

  it('allows a state-changing request without Origin when it has no ambient auth cookie', () => {
    const next = vi.fn();
    validateOrigin(request({}), {}, next);
    expect(next).toHaveBeenCalledWith();
  });

  it('requires Origin or Referer for browser requests using refresh cookies', () => {
    const next = vi.fn();
    validateOrigin(request({ cookie: 'identifikte_refresh_token=redacted' }), {}, next);
    expect(next.mock.calls[0][0].code).toBe('CSRF_ORIGIN_REQUIRED');
  });

  it('accepts an allowed Referer when Origin is absent', () => {
    const next = vi.fn();
    validateOrigin(request({
      cookie: 'identifikte_refresh_token=redacted',
      referer: 'http://localhost:5173/account/settings',
    }), {}, next);
    expect(next).toHaveBeenCalledWith();
  });

  it('preserves mobile bearer-token API requests without Origin', () => {
    const next = vi.fn();
    validateOrigin(request({ authorization: 'Bearer mobile-access-token' }), {}, next);
    expect(next).toHaveBeenCalledWith();
  });

  it('preserves mobile attendee refresh-header requests without Origin', () => {
    const next = vi.fn();
    validateOrigin(request({ 'x-refresh-token': 'mobile-refresh-token' }), {}, next);
    expect(next).toHaveBeenCalledWith();
  });

  it('does not apply CSRF checks to safe methods', () => {
    const next = vi.fn();
    validateOrigin(request({ origin: 'https://evil.example', cookie: 'identifikte_refresh_token=redacted' }, 'GET'), {}, next);
    expect(next).toHaveBeenCalledWith();
  });
});
