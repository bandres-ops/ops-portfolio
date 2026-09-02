import { describe, expect, it } from 'vitest';

const emailQueue = require('../../src/services/emailJobQueue');
const connector = require('../../src/services/connectorExecutionService');
const automation = require('../../src/services/automationService');

describe('phase 7 resilience contracts', () => {
  it('uses bounded exponential backoff for email jobs', () => {
    expect(emailQueue.computeBackoffDelayMs(1, 100, 1000)).toBe(100);
    expect(emailQueue.computeBackoffDelayMs(4, 100, 1000)).toBe(800);
    expect(emailQueue.computeBackoffDelayMs(20, 100, 1000)).toBe(1000);
  });

  it('classifies connector auth and validation errors as non-retryable', () => {
    expect(connector.classifyError({ statusCode: 401 })).toBe('AUTH_REQUIRED');
    expect(connector.classifyError({ statusCode: 422 })).toBe('NON_RETRYABLE');
    expect(connector.classifyError({ statusCode: 503 })).toBe('RETRYABLE');
  });

  it('adds bounded jitter to connector retry delays', () => {
    expect(connector.retryDelay(1, 0, () => 0)).toBe(30000);
    expect(connector.retryDelay(1, 0, () => 0.9999)).toBe(39999);
    expect(connector.retryDelay(100, 0, () => 1)).toBeLessThanOrEqual(24 * 60 * 60 * 1000);
  });

  it('caps automation execution attempts and records the final failure', async () => {
    const client = { query: async () => ({ rows: [{ id: 'execution-1', status: 'FAILED' }] }) };
    const execution = { id: 'execution-1', attempt: automation.DEFAULT_MAX_ATTEMPTS };
    const result = await automation.failExecution(client, execution, { code: 'PERMANENT', message: 'invalid payload' }, true);
    expect(result.rows[0].status).toBe('FAILED');
  });
});
