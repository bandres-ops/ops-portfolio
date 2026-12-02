import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

describe('Redis startup scheduling', () => {
  it('starts one connection after synchronous loading and allows retry after rejection', async () => {
    const scheduled = [];
    const client = { isReady: false, isOpen: false, on: vi.fn(), connect: vi.fn()
      .mockRejectedValueOnce(new Error('unavailable')).mockResolvedValueOnce('connected') };
    let options;
    const context = { require: () => ({ createClient: (config) => { options = config; return client; } }),
      module: { exports: {} }, process: { env: { NODE_ENV: 'test' } }, URL, console,
      setImmediate: (callback) => scheduled.push(callback) };
    vm.runInNewContext(readFileSync(new URL('../../src/config/redis.js', import.meta.url), 'utf8'), context);
    const { connectRedis } = context.module.exports;
    const first = connectRedis();
    const concurrent = connectRedis();
    expect(client.connect).not.toHaveBeenCalled();
    expect(scheduled).toHaveLength(1);
    expect(options.socket.connectTimeout).toBe(15000);
    const rejected = Promise.allSettled([first, concurrent]);
    scheduled.shift()();
    expect((await rejected).every((result) => result.status === 'rejected')).toBe(true);
    expect(client.connect).toHaveBeenCalledTimes(1);
    const retry = connectRedis();
    scheduled.shift()();
    await expect(retry).resolves.toBe('connected');
    expect(client.connect).toHaveBeenCalledTimes(2);
  });
});
