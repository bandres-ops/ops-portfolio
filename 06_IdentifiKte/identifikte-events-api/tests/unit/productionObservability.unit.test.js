import { describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import pino from 'pino';

const { sanitizeEvent, sanitizeUrl } = require('../../src/config/sentry');
const { serializeError } = require('../../src/config/logger');
const { redactUrl, serializeRequest, serializeResponse } = require('../../src/middleware/requestLogger');
const { wrapErrorSerializer, wrapRequestSerializer, wrapResponseSerializer } = require('pino-std-serializers');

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

  it('omits authentication headers from serialized request and response logs', () => {
    const secrets = {
      authorization: `Bearer ${crypto.randomUUID()}`,
      cookie: `session=${crypto.randomUUID()}`,
      accessToken: crypto.randomUUID(),
      setCookie: `refresh=${crypto.randomUUID()}; HttpOnly; Secure`,
    };
    const lines = [];
    const log = pino({
      serializers: {
        err: wrapErrorSerializer(serializeError),
        req: wrapRequestSerializer(serializeRequest),
        res: wrapResponseSerializer(serializeResponse),
      },
    }, {
      write: (line) => lines.push(line),
    });
    const req = {
      id: 'request-1',
      method: 'POST',
      originalUrl: '/api/auth/refresh',
      headers: {
        authorization: secrets.authorization,
        cookie: secrets.cookie,
        'x-access-token': secrets.accessToken,
        host: 'localhost',
      },
      socket: { remoteAddress: '127.0.0.1', remotePort: 1234 },
    };
    const res = {
      headersSent: true,
      statusCode: 200,
      getHeaders: () => ({
        'content-type': 'application/json',
        'Set-Cookie': [secrets.setCookie],
      }),
    };

    log.info({ req, res }, 'auth response');
    const upstreamError = Object.assign(new Error('synthetic request failure'), {
      code: 'UPSTREAM_FAILURE',
      statusCode: 502,
      config: { headers: { Authorization: secrets.authorization, Cookie: secrets.cookie } },
      response: {
        headers: { 'Set-Cookie': secrets.setCookie },
        data: { refreshToken: secrets.accessToken },
      },
    });
    log.error({ err: upstreamError }, 'upstream request failed');
    const serialized = lines.join('');

    expect(serialized).not.toContain(secrets.authorization);
    expect(serialized).not.toContain(secrets.cookie);
    expect(serialized).not.toContain(secrets.accessToken);
    expect(serialized).toContain('UPSTREAM_FAILURE');
    expect(serialized).toContain('"statusCode":502');
    expect(serialized).not.toContain(secrets.setCookie);
    expect(serialized).not.toContain(secrets.setCookie.split('=')[1].split(';')[0]);
    expect(serialized).toContain('"statusCode":200');
    expect(serialized).toContain('"content-type":"application/json"');
    expect(res.getHeaders()['Set-Cookie'][0]).toBe(secrets.setCookie);
  });
});
