#!/usr/bin/env node
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
require('dotenv').config();

const confirmation = 'CREATE_NONPROD_BACKUP';
const environment = String(process.env.BACKUP_TARGET_ENV || '').toLowerCase();
const databaseUrl = process.env.BACKUP_DATABASE_URL || process.env.DATABASE_URL;
const backupDir = path.resolve(process.env.BACKUP_DIR || path.join(process.cwd(), 'artifacts', 'backups'));

const fail = (message) => {
  console.error(`BACKUP BLOCKED: ${message}`);
  process.exitCode = 2;
};

const run = (command, args) => new Promise((resolve, reject) => {
  const child = spawn(command, args, { stdio: ['ignore', 'inherit', 'inherit'], shell: false });
  child.once('error', reject);
  child.once('exit', (code, signal) => resolve({ code, signal }));
});

const sha256 = async (filePath) => {
  const hash = crypto.createHash('sha256');
  const content = await fs.readFile(filePath);
  hash.update(content);
  return hash.digest('hex');
};

const safeDatabaseName = (value) => {
  try {
    const parsed = new URL(value);
    return parsed.pathname.replace(/^\//, '').replace(/[^a-zA-Z0-9_.-]/g, '_') || 'unknown';
  } catch {
    return 'unknown';
  }
};

const main = async () => {
  if (!databaseUrl) return fail('BACKUP_DATABASE_URL or DATABASE_URL is required');
  if (!['test', 'staging'].includes(environment)) return fail('BACKUP_TARGET_ENV must be test or staging');
  if (process.env.BACKUP_CONFIRMATION !== confirmation) return fail(`set BACKUP_CONFIRMATION=${confirmation}`);
  if (String(process.env.APP_ENV || '').toLowerCase() === 'production') return fail('production backups are not run by this local script');

  await fs.mkdir(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const backupPath = path.join(backupDir, `identifikte-${environment}-${stamp}.dump`);
  const result = await run('pg_dump', ['--format=custom', '--no-owner', '--no-privileges', '--file', backupPath, databaseUrl]);
  if (result.code !== 0) return fail(`pg_dump exited with ${result.code ?? 'signal'}`);

  const stat = await fs.stat(backupPath);
  if (!stat.isFile() || stat.size === 0) return fail('pg_dump produced an empty backup');
  const checksum = await sha256(backupPath);
  await fs.writeFile(`${backupPath}.sha256`, `${checksum}  ${path.basename(backupPath)}\n`, 'utf8');
  const metadata = {
    createdAt: new Date().toISOString(),
    environment,
    database: safeDatabaseName(databaseUrl),
    file: path.basename(backupPath),
    bytes: stat.size,
    sha256: checksum,
    release: process.env.APP_RELEASE || process.env.RENDER_GIT_COMMIT || process.env.GITHUB_SHA || 'unknown',
    migrationVersion: process.env.BACKUP_MIGRATION_VERSION || 'not-recorded',
  };
  await fs.writeFile(`${backupPath}.json`, `${JSON.stringify(metadata, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ status: 'PASS', backup: backupPath, metadata: `${backupPath}.json`, sha256: checksum, bytes: stat.size }));
};

main().catch((error) => { console.error(`BACKUP FAIL: ${error.message}`); process.exitCode = 1; });
