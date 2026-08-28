import { describe, expect, it } from 'vitest';

const crypto = require('crypto');
const delivery = require('../../src/services/outboundWebhookDeliveryService');

describe('outbound webhook delivery engine', () => {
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

  it('blocks private destinations', () => {
    expect(delivery.isPrivateAddress('127.0.0.1')).toBe(true);
    expect(delivery.isPrivateAddress('10.0.0.4')).toBe(true);
    expect(delivery.isPrivateAddress('::ffff:127.0.0.1')).toBe(true);
    expect(delivery.isPrivateAddress('::ffff:10.0.0.4')).toBe(true);
    expect(delivery.isPrivateAddress('8.8.8.8')).toBe(false);
  });
});
