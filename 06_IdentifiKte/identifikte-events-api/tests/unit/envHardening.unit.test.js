import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const envPath = fileURLToPath(new URL('../../src/config/env.js', import.meta.url));
const source = readFileSync(envPath, 'utf8');
const envRequire = createRequire(envPath);
const runEnv = (overrides = {}) => {
  const env = {
    PATH: process.env.PATH, NODE_ENV: 'test', PAYMENTS_ENABLED: 'false',
    PORT: '3000', DATABASE_URL: 'postgresql://test:secret@127.0.0.1:5432/test',
    JWT_SECRET: 'AccessKey-7f83d92a-55c6-49ef-b701-8afcbb8d1f23', JWT_REFRESH_SECRET: 'RefreshKey-3a12f771-25f4-448d-9a64-1ced0f774927',
    FRONTEND_URL: 'http://localhost:5173', USE_REDIS: 'false', ...overrides,
  };
  const errors = [];
  const module = { exports: {} };
  let status = 0;
  const sandbox = {
    module,
    exports: module.exports,
    URL,
    process: {
      env,
      exit(code) {
        status = code;
        const exitError = new Error(`process.exit(${code})`);
        exitError.code = 'TEST_PROCESS_EXIT';
        throw exitError;
      },
    },
    require(specifier) {
      if (specifier === 'dotenv') return { config: () => ({}) };
      return envRequire(specifier);
    },
    console: { error: (...args) => errors.push(args.join(' ')), warn: () => {} },
  };

  try {
    vm.runInNewContext(source, sandbox, { filename: envPath });
  } catch (error) {
    if (error.code !== 'TEST_PROCESS_EXIT') throw error;
  }

  return { status, stderr: errors.join('\n'), config: module.exports };
};

describe('environment hardening', () => {
  it('allows payments disabled without Mercado Pago configuration', () => { expect(runEnv().status).toBe(0); });
  it('rejects enabled payments without a token', () => { expect(runEnv({ PAYMENTS_ENABLED: 'true' }).stderr).toContain('MERCADOPAGO_ACCESS_TOKEN'); });
  it('rejects an invalid enabled payments webhook', () => {
    expect(runEnv({ PAYMENTS_ENABLED: 'true', MERCADOPAGO_ACCESS_TOKEN: 'test-token', MERCADOPAGO_WEBHOOK_URL: 'file:///tmp/hook' }).stderr).toContain('MERCADOPAGO_WEBHOOK_URL');
  });
  it('does not let production NODE_ENV inherit development security behavior', () => {
    const result = runEnv({ NODE_ENV: 'production', APP_ENV: 'development' });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('STORAGE_PROVIDER debe configurarse explícitamente');
  });
  it('fails production startup when persistent storage is not explicitly configured', () => {
    const result = runEnv({ NODE_ENV: 'production', APP_ENV: 'production' });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('STORAGE_PROVIDER');
  });
  it('does not require email or MFA keys while their features are not enabled', () => { expect(runEnv({ EMAIL_ENABLED: 'false' }).status).toBe(0); });
});
