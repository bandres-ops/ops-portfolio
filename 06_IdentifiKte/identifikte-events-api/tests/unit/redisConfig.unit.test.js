import { describe, expect, it } from 'vitest';

const { validateRedisUrl } = require('../../src/config/redis');

describe('Redis connection configuration', () => {
  it('accepts Redis TCP URLs with and without TLS', () => {
    expect(validateRedisUrl('redis://default:test-secret@localhost:6379').protocol).toBe('redis:');
    expect(validateRedisUrl('rediss://default:test-secret@example.upstash.io:6379').protocol).toBe('rediss:');
  });

  it('rejects Upstash REST URLs because the app uses the TCP client', () => {
    expect(() => validateRedisUrl('https://example.upstash.io')).toThrow(/redis:\/\/|rediss:\/\//i);
  });

  it('requires a URL when Redis is enabled in production', () => {
    expect(() => validateRedisUrl(undefined, { required: true })).toThrow(/REDIS_URL is required/i);
  });

  it('requires TLS when the production Upstash endpoint is used', () => {
    expect(() => validateRedisUrl('redis://default:test-secret@example.upstash.io:6379', { tlsRequired: true }))
      .toThrow(/rediss:\/\//i);
  });
});
