import { afterEach, describe, expect, it } from 'vitest';

const { startEmailWorker } = require('../../src/workers/emailWorker');

let runningWorker = null;

afterEach(async () => {
  await runningWorker?.stop();
  runningWorker = null;
});

describe('embedded email worker lifecycle', () => {
  it('starts one loop and reuses its handle when called more than once', async () => {
    const options = {
      registerSignalHandlers: false,
      pollIntervalMs: 60_000,
      pollOnceFn: async () => 0,
      scheduleRemindersFn: async () => {},
    };

    runningWorker = await startEmailWorker(options);
    const secondHandle = await startEmailWorker({ ...options, workerId: 'another-worker' });

    expect(secondHandle).toBe(runningWorker);
    expect(runningWorker.workerId).not.toBe('another-worker');
  });

  it('keeps polling errors inside the worker loop without rejecting the API process', async () => {
    let pollAttempts = 0;
    runningWorker = await startEmailWorker({
      registerSignalHandlers: false,
      pollIntervalMs: 1,
      pollOnceFn: async () => {
        pollAttempts += 1;
        if (pollAttempts === 1) throw new Error('temporary database failure');
        return 0;
      },
      scheduleRemindersFn: async () => {},
    });

    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(pollAttempts).toBeGreaterThanOrEqual(1);
    await expect(runningWorker.stop()).resolves.toBeUndefined();
  });
});
