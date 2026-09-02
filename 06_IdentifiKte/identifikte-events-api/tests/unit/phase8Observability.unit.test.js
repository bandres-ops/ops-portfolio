import { beforeEach, describe, expect, it } from 'vitest';

const workerHealth = require('../../src/observability/workerHealth');
const { sanitizeUrl, sanitizeEvent } = require('../../src/config/sentry');

describe('phase 8 observability safeguards', () => {
  beforeEach(() => workerHealth.resetWorkers());

  it('keeps readiness up for healthy critical workers and down for stale or stopped ones', () => {
    workerHealth.registerWorker('automation', { critical: true });
    expect(workerHealth.getWorkerReadiness().ready).toBe(true);

    workerHealth.recordWorkerStopped('automation');
    expect(workerHealth.getWorkerReadiness().ready).toBe(false);

    workerHealth.resetWorkers();
    workerHealth.registerWorker('automation', { critical: true });
    expect(workerHealth.getWorkerReadiness(Date.now() + 3 * 60 * 1000).ready).toBe(false);
  });

  it('does not fail readiness for an optional worker failure', () => {
    workerHealth.registerWorker('post-event-report');
    workerHealth.recordWorkerFailure('post-event-report', { code: 'OPTIONAL_FAILURE' });
    expect(workerHealth.getWorkerReadiness().ready).toBe(true);
  });

  it('tracks worker start, failure and stopped state without sensitive payloads', () => {
    workerHealth.registerWorker('email', { critical: true });
    workerHealth.recordWorkerFailure('email', { code: 'DB_UNAVAILABLE', message: 'secret should not be stored' });
    workerHealth.recordWorkerStopped('email');

    expect(workerHealth.snapshotWorkers()).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'email', critical: true, status: 'stopped', failures: 1, lastFailureCode: 'DB_UNAVAILABLE' }),
    ]));
    expect(JSON.stringify(workerHealth.snapshotWorkers())).not.toContain('secret should not be stored');
  });

  it('redacts signed storage URLs and request payloads before Sentry', () => {
    expect(sanitizeUrl('https://storage.example/file?X-Amz-Signature=secret')).toContain('query=[REDACTED]');
    const event = sanitizeEvent({
      request: { url: 'https://api.example.test/users?email=user@example.test', data: { password: 'secret' }, headers: { authorization: 'Bearer secret' } },
      user: { id: 'user-id', email: 'user@example.test', role: 'staff' },
    });
    expect(event.request.data).toBeUndefined();
    expect(event.request.headers.authorization).toBe('[REDACTED]');
    expect(event.user).toEqual({ role: 'staff' });
  });
});
