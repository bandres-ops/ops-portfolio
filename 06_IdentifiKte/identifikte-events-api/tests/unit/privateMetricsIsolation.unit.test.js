import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const result = () => {
  const output = execFileSync(process.execPath, [path.resolve('tests/helpers/privateMetricsFixture.cjs')], {
    encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'test', PAYMENTS_ENABLED: 'true', MERCADOPAGO_ACCESS_TOKEN: 'TEST', MERCADOPAGO_WEBHOOK_URL: 'http://localhost:3000/webhook', MERCADOPAGO_WEBHOOK_SECRET: 'test-webhook-secret' },
    timeout: 20000,
  });
  return JSON.parse(output.trim().split('\n').at(-1));
};

describe('private organization HTTP boundaries', () => {
  it('isolates dashboard and email logs and prohibits shared caching', () => {
    const { outcomes, queries } = result();
    for (const item of outcomes) {
      expect(item.status).toEqual([200, 200]);
      expect(item.b).not.toEqual(item.a);
      expect(item.cache).toContain('no-store');
    }
    expect(queries).toContain('org-b');
  });


});
