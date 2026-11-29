import { describe, expect, it, vi } from 'vitest';
const { probeRedis } = require('../../src/observability/probeRedis');

describe('bounded Redis readiness probe', () => {
  it('fails immediately for a reconnecting client instead of queueing a health command', async () => {
    const client = { isReady: false, withAbortSignal: vi.fn() };
    await expect(probeRedis(client)).rejects.toThrow('Redis not ready');
    expect(client.withAbortSignal).not.toHaveBeenCalled();
  });
  it('accepts only PONG and attaches an abort deadline', async () => {
    const command = { ping: vi.fn().mockResolvedValue('PONG') };
    const client = { isReady: true, withAbortSignal: vi.fn().mockReturnValue(command) };
    await expect(probeRedis(client)).resolves.toBeUndefined();
    expect(client.withAbortSignal.mock.calls[0][0]).toBeInstanceOf(AbortSignal);
    command.ping.mockResolvedValue('not-ready');
    await expect(probeRedis(client)).rejects.toThrow('Invalid Redis');
  });
  it('aborts a command that never responds', async () => {
    const client = { isReady: true, withAbortSignal: (signal) => ({ ping: () => new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }) }) };
    await expect(probeRedis(client, 10)).rejects.toMatchObject({ name: 'TimeoutError' });
  });
});
