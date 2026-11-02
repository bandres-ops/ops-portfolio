import { afterEach, describe, expect, it, vi } from 'vitest';

const crypto = require('crypto');
const dns = require('dns');
const delivery = require('../../src/services/outboundWebhookDeliveryService');

const lookup = (hostname) => new Promise((resolve, reject) => {
  delivery.safeDnsLookup(hostname, { family: 0 }, (error, address, family) => {
    if (error) reject(error);
    else resolve({ address, family });
  });
});

describe('outbound webhook delivery engine', () => {
  afterEach(() => vi.restoreAllMocks());
  it('uses bounded retries and classifies HTTP failures', () => {
    expect(delivery.MAX_ATTEMPTS).toBe(6);
    expect(delivery.RETRY_DELAYS_MS).toEqual([0, 60000, 300000, 900000, 3600000, 21600000]);
    expect(delivery.classifyFailure({ response: { status: 429 } })).toMatchObject({ retryable: true, code: 'HTTP_429' });
    expect(delivery.classifyFailure({ response: { status: 422 } })).toMatchObject({ retryable: false, code: 'HTTP_422' });
    expect(delivery.classifyFailure({ code: 'ETIMEDOUT' })).toMatchObject({ retryable: true, code: 'TIMEOUT' });
  });

  it('bounds response excerpts', () => {
    expect(delivery.safeResponseExcerpt({ headers: { 'content-type': 'text/plain' }, data: 'a'.repeat(5000) })).toHaveLength(4096);
    expect(delivery.safeResponseExcerpt({ headers: { 'content-type': 'image/png' }, data: 'binary' })).toBeNull();
  });

  it('signs the exact serialized body with HMAC-SHA256', () => {
    const body = '{"id":"evt-1"}';
    const digest = crypto.createHmac('sha256', 'secret').update(`1700000000.delivery-1.${body}`).digest('hex');
    expect(delivery.buildSignature({ secret: 'secret', timestamp: 1700000000, deliveryId: 'delivery-1', body })).toBe(`t=1700000000,v1=${digest}`);
  });

  it.each([
    '127.0.0.1', '10.0.0.4', '[::1]', '0:0:0:0:0:0:0:1', 'fc00::1', 'fe80::1',
    '::ffff:127.0.0.1', '[::ffff:7f00:1]', '::ffff:0:127.0.0.1',
    '64:ff9b::127.0.0.1', '64:ff9b:1::7f00:1', '2002:7f00:1::',
  ])('blocks non-public literal %s after canonical parsing', (address) => {
    expect(delivery.isPrivateAddress(address)).toBe(true);
  });

  it.each([
    '8.8.8.8', '2606:4700:4700::1111', '::ffff:8.8.8.8', '64:ff9b::8.8.8.8',
  ])('allows public literal %s', (address) => {
    expect(delivery.isPrivateAddress(address)).toBe(false);
  });

  it('normalizes bracketed URL literals before applying the policy', () => {
    expect(() => delivery.assertAllowedWebhookUrl('https://[0:0:0:0:0:0:0:1]/hook'))
      .toThrow(expect.objectContaining({ code: 'SSRF_BLOCKED' }));
    expect(() => delivery.assertAllowedWebhookUrl('https://[::ffff:127.0.0.1]/hook'))
      .toThrow(expect.objectContaining({ code: 'SSRF_BLOCKED' }));
    expect(delivery.assertAllowedWebhookUrl('https://[2606:4700:4700::1111]/hook'))
      .toMatchObject({ hostname: '2606:4700:4700::1111', normalizedAddress: '2606:4700:4700::1111' });
  });

  it.each([
    'https://localhost./hook',
    'https://service.localhost/hook',
    'https://user:password@example.com/hook',
    'https://[fe80::1%25eth0]/hook',
  ])('rejects ambiguous destination %s', (url) => {
    expect(() => delivery.assertAllowedWebhookUrl(url))
      .toThrow(expect.objectContaining({ code: 'SSRF_BLOCKED' }));
  });

  it('rejects private and mixed DNS answers instead of silently choosing a public result', async () => {
    vi.spyOn(dns, 'lookup')
      .mockImplementationOnce((_hostname, _options, callback) => callback(null, [{ address: '10.0.0.4', family: 4 }]))
      .mockImplementationOnce((_hostname, _options, callback) => callback(null, [
        { address: '2606:4700:4700::1111', family: 6 },
        { address: '::ffff:127.0.0.1', family: 6 },
      ]));

    await expect(lookup('private.example.test')).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });
    await expect(lookup('mixed.example.test')).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });
  });

  it('returns a canonical public address from DNS without making a request', async () => {
    vi.spyOn(dns, 'lookup').mockImplementation((_hostname, _options, callback) => callback(null, [
      { address: '2606:4700:4700:0:0:0:0:1111', family: 6 },
    ]));

    await expect(lookup('public.example.test')).resolves.toEqual({ address: '2606:4700:4700::1111', family: 6 });
  });
});
