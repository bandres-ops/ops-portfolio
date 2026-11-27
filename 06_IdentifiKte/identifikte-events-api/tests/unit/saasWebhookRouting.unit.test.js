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

describe('SaaS billing HTTP boundary', () => {
  it('lets an unauthenticated webhook reach signature validation and keeps billing private', () => {
    const actual = result();
    expect(actual.webhook).toBe(403);
    expect(actual.privateRoute).toBe(401);
    expect(actual.signed).toBe(200);
    expect(actual.webhookContexts.length).toBeGreaterThan(0);
    expect(actual.webhookContexts.every((scope) => scope === 'global')).toBe(true);
  });
});
