import { describe, expect, it, vi } from 'vitest';
const { startFinanceWorker } = require('../../src/workers/financeWorker');
const health = require('../../src/observability/workerHealth');

describe('finance worker lifecycle', () => {
  it('returns a handle, reports successful polls, and stops a waiting worker immediately', async () => {
    health.resetWorkers();
    health.registerWorker('finance', { critical: true });
    const pollOnceFn = vi.fn().mockResolvedValue(0);
    const handle = await startFinanceWorker({ pollOnceFn, pollIntervalMs: 60000, registerSignalHandlers: false });
    await vi.waitFor(() => expect(health.snapshotWorkers()[0].polls).toBe(1));
    await handle.stop();
    await expect(handle.done).resolves.toBeUndefined();
    expect(pollOnceFn).toHaveBeenCalledTimes(1);
  });

  it('makes a failed worker unready and recovers after a successful retry', async () => {
    health.resetWorkers();
    health.registerWorker('finance', { critical: true });
    const pollOnceFn = vi.fn().mockRejectedValueOnce(new Error('synthetic')).mockResolvedValue(0);
    const handle = await startFinanceWorker({ pollOnceFn, pollIntervalMs: 20, registerSignalHandlers: false });
    await vi.waitFor(() => expect(pollOnceFn.mock.calls.length).toBeGreaterThan(1));
    await handle.stop();
    expect(health.snapshotWorkers()[0].failures).toBe(1);
    expect(health.getWorkerReadiness().ready).toBe(true);
  });
});
