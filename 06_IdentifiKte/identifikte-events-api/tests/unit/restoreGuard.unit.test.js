import { describe, expect, it, vi } from 'vitest';
import { assertSafeRestoreTarget, REQUIRED_CONFIRMATION, runDestructiveRestore } from '../../scripts/postgres-restore-test.js';

const safe = 'postgresql://testuser:secret@localhost:5433/identifikte_ephemeral_restore_ci_test';
const envFor = (extra = {}) => ({
  RESTORE_TARGET_ENV: 'test',
  RESTORE_CONFIRMATION: REQUIRED_CONFIRMATION,
  ...extra,
});
const withEnv = (env, callback) => {
  const keys = ['RESTORE_TARGET_ENV', 'RESTORE_CONFIRMATION', 'DATABASE_URL', 'TEST_DATABASE_URL', 'BACKUP_DATABASE_URL', 'PRODUCTION_DATABASE_URL', 'STAGING_DATABASE_URL', 'PRIMARY_DATABASE_URL', 'RENDER_DATABASE_URL', 'NEON_DATABASE_URL', 'DIRECT_URL'];
  const old = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  keys.forEach((key) => delete process.env[key]);
  Object.assign(process.env, env);
  try { return callback(); } finally {
    keys.forEach((key) => delete process.env[key]);
    Object.entries(old).forEach(([key, value]) => { if (value !== undefined) process.env[key] = value; });
  }
};

describe('destructive restore target guard', () => {
  it.each(['localhost', '127.0.0.1'])('allows dedicated disposable database at %s', (host) => {
    expect(() => withEnv(envFor(), () => assertSafeRestoreTarget(safe.replace('localhost', host)))).not.toThrow();
  });
  it.each([
    ['remote host', safe.replace('localhost', 'db.example.com'), envFor()],
    ['ambiguous name', safe.replace('identifikte_ephemeral_restore_ci_test', 'production_test'), envFor()],
    ['substring only', safe.replace('identifikte_ephemeral_restore_ci_test', 'attendee_test'), envFor()],
    ['protected database', safe, envFor({ DATABASE_URL: 'postgresql://testuser:other@localhost:5433/identifikte_ephemeral_restore_ci_test' })],
    ['protected staging', safe, envFor({ STAGING_DATABASE_URL: 'postgres://testuser:other@localhost:5433/identifikte_ephemeral_restore_ci_test' })],
    ['protected production', safe, envFor({ PRODUCTION_DATABASE_URL: 'postgres://testuser:other@localhost:5433/identifikte_ephemeral_restore_ci_test' })],
    ['missing explicit port', safe.replace(':5433', ''), envFor()],
    ['non-PostgreSQL protocol', safe.replace('postgresql:', 'https:'), envFor()],
    ['unapproved user', safe.replace('testuser', 'admin'), envFor()],
    ['missing confirmation', safe, { RESTORE_TARGET_ENV: 'test' }],
  ])('rejects %s', (_label, url, env) => {
    expect(() => withEnv(env, () => assertSafeRestoreTarget(url))).toThrow();
  });
  it('never includes target credentials in guard errors', () => {
    let message = '';
    try {
      withEnv(envFor(), () => assertSafeRestoreTarget('postgresql://admin:super-secret@remote.invalid:5432/identifikte_ephemeral_restore_ci_test'));
    } catch (error) { message = error.message; }
    expect(message).toBe('Refusing restore: target host must be loopback');
    expect(message).not.toContain('super-secret');
  });
  it('does not invoke pg_restore callback for an unsafe target', () => {
    const restore = vi.fn();
    expect(() => withEnv(envFor(), () => runDestructiveRestore(
      safe.replace('localhost', 'remote.example'), restore,
    ))).toThrow();
    expect(restore).not.toHaveBeenCalled();
  });
});
