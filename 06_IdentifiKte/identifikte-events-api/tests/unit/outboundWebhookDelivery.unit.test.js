import { describe, expect, it } from 'vitest';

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
});
