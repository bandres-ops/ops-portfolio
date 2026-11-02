const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validate, authorized, KEY_PATTERN } = require('../identifikte-backup-config.cjs');
const env = () => ({ GITHUB_REPOSITORY: 'bandres-ops/ops-portfolio', GITHUB_REF: 'refs/heads/main', GITHUB_EVENT_NAME: 'workflow_dispatch', VALIDATION_ONLY: 'true',
  GITHUB_RUN_ID: '123456789', GITHUB_RUN_ATTEMPT: '1', R2_ACCOUNT_ID: 'a'.repeat(32), R2_ENDPOINT: `https://${'a'.repeat(32)}.r2.cloudflarestorage.com`,
  BUCKET_NAME: 'identifikte-private-backups', AWS_ACCESS_KEY_ID: 'synthetic-access', AWS_SECRET_ACCESS_KEY: 'synthetic-secret',
  BACKUP_DATABASE_URL: 'postgresql://synthetic:synthetic@ep-example.neon.tech/identifikte?sslmode=require',
  RESTORE_DATABASE_URL: 'postgresql://testuser:synthetic@127.0.0.1:5432/identifikte_ephemeral_restore_ci_test', RESTORE_TARGET_ENV: 'test', RESTORE_CONFIRMATION: 'RESTORE_TO_TEMPORARY_DB',
});
for (const mode of ['backup', 'restore']) {
  test(`${mode}: manual defaults to config only, without dump/upload/restore`, () => assert.deepEqual(validate(mode, env()), { performOperation: false, filename: '' }));
  for (const override of [{ GITHUB_REPOSITORY: 'other/ops-portfolio' }, { GITHUB_REF: 'refs/heads/feature' }, { GITHUB_EVENT_NAME: 'pull_request' }, { GITHUB_EVENT_NAME: 'push' }]) {
    test(`${mode}: rejects unauthorized run ${JSON.stringify(override)}`, () => {
      const input = { ...env(), ...override }; assert.equal(authorized(input), false); assert.throws(() => validate(mode, input), /not authorized/);
    });
  }
  for (const key of ['R2_ACCOUNT_ID', 'BUCKET_NAME', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY']) test(`${mode}: fails closed without ${key}`, () => assert.throws(() => validate(mode, { ...env(), [key]: '' }), /Missing/));
  test(`${mode}: rejects unspecified manual operation mode`, () => assert.throws(() => validate(mode, { ...env(), VALIDATION_ONLY: undefined }), /explicit boolean/));
  test(`${mode}: rejects endpoint mismatch`, () => assert.throws(() => validate(mode, { ...env(), R2_ENDPOINT: 'https://another-account.example' }), /does not match/));
}
test('schedule enables a new backup and every rerun has a new key', () => {
  const input = { ...env(), GITHUB_EVENT_NAME: 'schedule', VALIDATION_ONLY: '' };
  const first = validate('backup', input); const retry = validate('backup', { ...input, GITHUB_RUN_ATTEMPT: '2' });
  assert.equal(first.performOperation, true); assert.equal(KEY_PATTERN.test(first.filename), true); assert.notEqual(first.filename, retry.filename);
});
test('explicit manual false enables backup and ephemeral restore only', () => {
  assert.equal(validate('backup', { ...env(), VALIDATION_ONLY: 'false' }).performOperation, true);
  assert.equal(validate('restore', { ...env(), VALIDATION_ONLY: 'false' }).performOperation, true);
});
test('scheduled restore enables only the guarded ephemeral drill', () => assert.equal(validate('restore', { ...env(), GITHUB_EVENT_NAME: 'schedule', VALIDATION_ONLY: '' }).performOperation, true));
for (const url of ['', 'not-a-url', 'https://db.example', 'postgresql://user:secret@db.example/data', 'postgresql://user:secret@localhost/data?sslmode=require']) test(`reject invalid source URL ${url}`, () => assert.throws(() => validate('backup', { ...env(), BACKUP_DATABASE_URL: url }), /BACKUP_DATABASE_URL/));
for (const url of ['postgresql://testuser:synthetic@remote.example:5432/identifikte_ephemeral_restore_ci_test', 'postgresql://testuser:synthetic@127.0.0.1:5432/production', 'postgresql://root:synthetic@127.0.0.1:5432/identifikte_ephemeral_restore_ci_test']) test('existing guard rejects an unsafe restore target', () => assert.throws(() => validate('restore', { ...env(), RESTORE_DATABASE_URL: url }), /Refusing restore/));
for (const key of ['other-project.dump', '../identifikte-backup-2026-10-30T02-00-00Z.dump', 'folder/identifikte-backup-2026-10-30T02-00-00Z.dump', 'identifikte-backup-invalid.dump', '$(touch injected).dump']) test(`reject foreign or malformed backup key ${key}`, () => assert.throws(() => validate('restore', { ...env(), REQUESTED_BACKUP_KEY: key }), /backup_key/));
for (const key of ['identifikte-backup-2026-10-30T02-00-00Z.dump', 'identifikte-backup-2026-10-30T02-00-00Z-123456789-2.dump']) test(`accept scoped legacy/new key ${key}`, () => assert.equal(validate('restore', { ...env(), REQUESTED_BACKUP_KEY: key }).performOperation, false));
test('workflow discovery, dispatch guards, scoped secrets and no-overwrite commands', () => {
  const root = path.resolve(__dirname, '../../..');
  for (const name of ['postgres-backup-r2.yml', 'postgres-restore-test.yml']) {
    const content = fs.readFileSync(path.join(root, '.github/workflows', name), 'utf8');
    assert.equal(fs.existsSync(path.join(root, '06_IdentifiKte/.github/workflows', name)), false);
    assert.match(content, /workflow_dispatch:/); assert.match(content, /default: true/);
    assert.match(content, /github.repository == 'bandres-ops\/ops-portfolio'/); assert.match(content, /github.ref == 'refs\/heads\/main'/);
    assert.match(content, /contents: read/); assert.match(content, /persist-credentials: false/);
    assert.doesNotMatch(content, /secrets\.(?:BACKUP_DATABASE_URL|R2_)/);
    for (const step of content.split(/\n      - /).filter((part) => /(?:pg_dump|aws s3|postgres-restore-test\.js|postgres-backup-verify\.js)/.test(part))) assert.match(step, /if: steps.config.outputs.perform_operation == 'true'/);
  }
  const backup = fs.readFileSync(path.join(root, '.github/workflows/postgres-backup-r2.yml'), 'utf8');
  assert.equal(backup.includes("cron: '17 */6 * * *'"), true); assert.equal((backup.match(/--if-none-match '\*'/g) || []).length, 2);
  const restore = fs.readFileSync(path.join(root, '.github/workflows/postgres-restore-test.yml'), 'utf8');
  assert.match(restore, /--prefix 'identifikte-backup-'/); assert.doesNotMatch(restore, /put-object|delete-object|pg_dump/); assert.equal(restore.includes("cron: '43 6 1 * *'"), true);
});
test('manual validation CLI writes only its local outputs and never prints secret values', () => {
  const { spawnSync } = require('node:child_process');
  const os = require('node:os');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'identifikte-f07-'));
  try {
    for (const mode of ['backup', 'restore']) {
      const output = path.join(folder, `${mode}.output`);
      const result = spawnSync(process.execPath, [path.resolve(__dirname, '../identifikte-backup-config.cjs'), mode], { env: { ...env(), GITHUB_OUTPUT: output }, encoding: 'utf8' });
      assert.equal(result.status, 0, result.stderr);
      assert.match(fs.readFileSync(output, 'utf8'), /^perform_operation=false\nfilename=\n$/);
      assert.match(result.stdout, /validation only/);
      assert.doesNotMatch(result.stdout + result.stderr, /synthetic-access|synthetic-secret|ep-example/);
    }
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
});
