const { spawnSync } = require('child_process');
const { readdirSync, statSync } = require('fs');
const { join, extname } = require('path');
const { logger } = require('../src/config/logger');

const srcDir = join(process.cwd(), 'src');

const collectJsFiles = (dir) =>
  readdirSync(dir).flatMap((entry) => {
    const fullPath = join(dir, entry);
    const stats = statSync(fullPath);

    if (stats.isDirectory()) {
      return collectJsFiles(fullPath);
    }

    return extname(fullPath) === '.js' ? [fullPath] : [];
  });

const files = collectJsFiles(srcDir);
const failed = [];

for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], {
    stdio: 'pipe',
    encoding: 'utf8',
  });

  if (result.status !== 0) {
    failed.push({ file, stderr: result.stderr || result.stdout });
  }
}

if (failed.length > 0) {
  for (const item of failed) {
    logger.error({ file: item.file, stderr: item.stderr.trim() }, 'Syntax check failed');
  }

  process.exit(1);
}

logger.info({ files: files.length }, 'Build verification passed');
