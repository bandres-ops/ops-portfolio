import { describe, expect, it } from 'vitest';

const service = require('../../src/services/connectorExecutionService');

describe('connector execution policy', () => {
  it('builds stable idempotency keys', () => {
    expect(service.idempotency({ organizationId: 'org', installationId: 'ins', operation: 'read', sourceType: 'event', sourceId: '1' })).toBe('connector:org:ins:read:event:1:v1');
  });
  it('classifies auth and rate limit errors safely', () => {
    expect(service.classifyError({ statusCode: 401 })).toBe('AUTH_REQUIRED');
    expect(service.classifyError({ statusCode: 429 })).toBe('RATE_LIMITED');
    expect(service.classifyError({ statusCode: 422 })).toBe('NON_RETRYABLE');
  });
  it('bounds retry delays and honors bounded Retry-After', () => {
    expect(service.retryDelay(1, 1_000, () => 0)).toBe(30_000);
    expect(service.retryDelay(1, 90_000_000, () => 0)).toBe(86_400_000);
  });
  it('sanitizes provider summaries', () => {
    expect(service.safeSummary('line 1\nline 2').length).toBeLessThanOrEqual(240);
    expect(service.safeSummary('line 1\nline 2')).toBe('line 1 line 2');
  });
  it('does not expose input or result payloads in execution DTOs', () => {
    const dto = service.safeDto({ id: '1', input_payload: { secret: 'x' }, result_metadata: { token: 'x' }, status: 'SUCCEEDED' });
    expect(dto).not.toHaveProperty('inputPayload');
    expect(dto).not.toHaveProperty('resultMetadata');
  });
});
