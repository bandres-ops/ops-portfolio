import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const { validateTestDatabaseTarget, runWithDisposableTestDatabase } = require('../../scripts/testDatabaseSafety');

const makeTestUrl = (database) => `postgresql://testuser:super-secret@127.0.0.1:5436/${database}`;
const safeEnv = (database = 'identifikte_ephemeral_phase4_validation_test', overrides = {}) => ({
  NODE_ENV: 'test',
  TEST_DATABASE_URL: makeTestUrl(database),
  DATABASE_URL: makeTestUrl(database),
  ...overrides,
});

describe('destructive integration database guard', () => {
  it('rejects a missing TEST_DATABASE_URL before running the operation', () => {
    const operation = vi.fn();
    expect(() => runWithDisposableTestDatabase(operation, { env: safeEnv(undefined, { TEST_DATABASE_URL: undefined, DATABASE_URL: undefined }) }))
      .toThrow('TEST_DATABASE_URL required');
    expect(operation).not.toHaveBeenCalled();
  });

  it('rejects any environment other than test', () => {
    expect(() => validateTestDatabaseTarget(safeEnv(undefined, { NODE_ENV: 'development' })))
      .toThrow('NODE_ENV=test');
  });

  it.each([
    'identifikte_test',
    'identifikte_phase4c_validation_test',
    'random_test',
    'identifikte_dev_test',
    'test',
    'identifikte_ephemeral__ci_test',
    'identifikte_ephemeral_ci_test_extra',
    'identifikte_ephemeral_ci_test_testx',
  ])('rejects database name %s', (database) => {
    expect(() => validateTestDatabaseTarget(safeEnv(database)))
      .toThrow('Refusing destructive integration DB target');
  });

  it('rejects remote targets even when the database name is ephemeral', () => {
    for (const url of [
      'postgresql://testuser:secret@db.example.com:5432/identifikte_ephemeral_phase4_validation_test',
    ]) {
      expect(() => validateTestDatabaseTarget(safeEnv(undefined, { TEST_DATABASE_URL: url, DATABASE_URL: url })))
        .toThrow('Refusing destructive integration DB target');
    }
  });

  it('rejects DATABASE_URL when it differs from TEST_DATABASE_URL', () => {
    expect(() => validateTestDatabaseTarget(safeEnv(undefined, {
      DATABASE_URL: 'postgresql://testuser:other@127.0.0.1:5436/identifikte_ephemeral_other_test',
    }))).toThrow('DATABASE_URL must exactly match');
  });

  it.each([
    'identifikte_ephemeral_phase4_validation_test',
    'identifikte_ephemeral_ci_api_test',
  ])('allows explicit ephemeral target %s', (database) => {
    expect(validateTestDatabaseTarget(safeEnv(database))).toEqual({
      host: '127.0.0.1', port: '5436', database, user: 'testuser',
    });
  });

  it('never includes the password in sanitized output or errors', () => {
    const output = [];
    const logger = { info: (line) => output.push(line) };
    runWithDisposableTestDatabase(() => 'ok', { env: safeEnv(), logger });
    expect(output.join('\n')).toContain('database=identifikte_ephemeral_phase4_validation_test');
    expect(output.join('\n')).not.toContain('super-secret');

    let message;
    try {
      validateTestDatabaseTarget(safeEnv({ TEST_DATABASE_URL: 'not-a-url' }));
    } catch (error) {
      message = error.message;
    }
    expect(message).not.toContain('super-secret');
  });

  it('validates the destination before migration, reset, or any destructive callback', () => {
    const migrateOrReset = vi.fn();
    expect(() => runWithDisposableTestDatabase(migrateOrReset, {
      env: safeEnv(undefined, { TEST_DATABASE_URL: undefined, DATABASE_URL: undefined }),
      logger: { info: vi.fn() },
    })).toThrow();
    expect(migrateOrReset).not.toHaveBeenCalled();
  });

  it('validates the destination before cleanup', () => {
    const cleanup = vi.fn();
    expect(() => runWithDisposableTestDatabase(cleanup, {
      env: safeEnv('identifikte_test'),
      logger: { info: vi.fn() },
    })).toThrow('Refusing destructive integration DB target');
    expect(cleanup).not.toHaveBeenCalled();
  });
});
