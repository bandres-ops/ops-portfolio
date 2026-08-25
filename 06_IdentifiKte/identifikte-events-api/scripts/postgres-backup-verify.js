#!/usr/bin/env node

const crypto = require('node:crypto');
const fs = require('node:fs');
const fsPromises = require('node:fs/promises');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const usage = () => {
  console.error('Usage: node scripts/postgres-backup-verify.js <backup.dump> [backup.dump.sha256]');
};

const checksumFile = async (filePath) => new Promise((resolve, reject) => {
  const hash = crypto.createHash('sha256');
  const stream = fs.createReadStream(filePath);
  stream.on('error', reject);
  stream.on('data', (chunk) => hash.update(chunk));
  stream.on('end', () => resolve(hash.digest('hex')));
});

const readExpectedChecksum = async (checksumPath) => {
  const contents = await fsPromises.readFile(checksumPath, 'utf8');
  const expected = contents.trim().split(/\s+/)[0]?.toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(expected || '')) {
    throw new Error(`Invalid SHA-256 checksum file: ${path.basename(checksumPath)}`);
  }
  return expected;
};

const runPgRestoreList = (backupPath, run = spawnSync) => {
  const executable = process.env.PG_RESTORE_PATH || 'pg_restore';
  const result = run(executable, ['--list', '--exit-on-error', backupPath], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`pg_restore --list failed with exit code ${result.status}`);
  }
  return result.stdout || '';
};

const verifyBackup = async (backupPath, checksumPath = `${backupPath}.sha256`, options = {}) => {
  const stat = await fsPromises.stat(backupPath);
  if (!stat.isFile() || stat.size <= 0) throw new Error('Backup file is missing or empty');

  const expected = await readExpectedChecksum(checksumPath);
  const actual = await checksumFile(backupPath);
  if (actual !== expected) throw new Error('Checksum mismatch: backup SHA-256 does not match sidecar');

  const listing = runPgRestoreList(backupPath, options.run || spawnSync);
  return {
    backup: path.basename(backupPath),
    bytes: stat.size,
    checksum: actual,
    entries: listing.split('\n').filter(Boolean).length,
  };
};

const main = async () => {
  const [, , backupPath, checksumPath] = process.argv;
  if (!backupPath) {
    usage();
    process.exitCode = 2;
    return;
  }

  const result = await verifyBackup(backupPath, checksumPath || `${backupPath}.sha256`);
  console.log(JSON.stringify({ ...result, status: 'BACKUP_VALID' }));
};

if (require.main === module) {
  main().catch((error) => {
    console.error(`Backup verification failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { checksumFile, readExpectedChecksum, runPgRestoreList, verifyBackup };
