require('dotenv').config();

const fs = require('fs/promises');
const { createReadStream } = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { logger } = require('../src/config/logger');

const command = (process.argv[2] || 'backup').toLowerCase();
const commandArg = process.argv[3];

const parseIntegerEnv = (name, defaultValue, { min, max } = {}) => {
  const rawValue = process.env[name];
  if (rawValue === undefined || rawValue === null || rawValue.trim() === '') {
    return defaultValue;
  }

  const parsed = Number.parseInt(rawValue, 10);
  if (Number.isNaN(parsed)) {
    throw new Error(`${name} debe ser un numero entero`);
  }

  if (typeof min === 'number' && parsed < min) {
    throw new Error(`${name} debe ser mayor o igual que ${min}`);
  }

  if (typeof max === 'number' && parsed > max) {
    throw new Error(`${name} debe ser menor o igual que ${max}`);
  }

  return parsed;
};

const normalizeSegment = (value, fallback) => {
  const normalized = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '');

  return normalized || fallback;
};

const resolveDatabaseName = (databaseUrl) => {
  try {
    const parsed = new URL(databaseUrl);
    const name = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
    return name || 'database';
  } catch {
    return 'database';
  }
};

const resolveBackupConfig = ({ requireDatabaseUrl = true } = {}) => {
  const databaseUrl = process.env.BACKUP_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim();

  if (requireDatabaseUrl && !databaseUrl) {
    throw new Error('DATABASE_URL o BACKUP_DATABASE_URL es requerido para crear backups');
  }

  const backupDir = path.resolve(process.cwd(), process.env.BACKUP_DIR?.trim() || 'backups');
  const retentionDays = parseIntegerEnv('BACKUP_RETENTION_DAYS', 30, { min: 1, max: 3650 });
  const compressionLevel = parseIntegerEnv('BACKUP_COMPRESSION_LEVEL', 6, { min: 0, max: 9 });
  const dumpPath = process.env.PG_DUMP_PATH?.trim() || 'pg_dump';
  const restorePath = process.env.PG_RESTORE_PATH?.trim() || 'pg_restore';
  const backupPrefix = normalizeSegment(
    process.env.BACKUP_NAME_PREFIX?.trim() || (databaseUrl ? resolveDatabaseName(databaseUrl) : 'database'),
    'database'
  );

  return {
    databaseUrl,
    backupDir,
    retentionDays,
    compressionLevel,
    dumpPath,
    restorePath,
    backupPrefix,
  };
};

const resolveRestoreConfig = () => {
  const databaseUrl = process.env.RESTORE_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim();

  if (!databaseUrl) {
    throw new Error('DATABASE_URL o RESTORE_DATABASE_URL es requerido para restaurar');
  }

  const restorePath = process.env.PG_RESTORE_PATH?.trim() || 'pg_restore';

  return {
    databaseUrl,
    restorePath,
  };
};

const runCommand = (binary, args, label) =>
  new Promise((resolve, reject) => {
    logger.info({ binary }, `${label} iniciado`);

    const child = spawn(binary, args, {
      stdio: 'inherit',
      windowsHide: true,
    });

    child.on('error', (error) => {
      reject(
        new Error(
          `${label} no pudo iniciarse. Verifica que ${binary} exista y este en PATH. Detalle: ${error.message}`
        )
      );
    });

    child.on('close', (exitCode) => {
      if (exitCode === 0) {
        resolve();
        return;
      }

      reject(new Error(`${label} fallo con codigo ${exitCode}`));
    });
  });

const formatTimestamp = (date) => date.toISOString().replace(/:/g, '-').replace(/\.\d{3}Z$/, 'Z');

const formatBytes = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
};

const readFileSha256 = async (filePath) =>
  new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = createReadStream(filePath);

    stream.on('error', reject);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
  });

const readTextIfExists = async (filePath) => {
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      return null;
    }

    throw error;
  }
};

const writeBackupSidecars = async ({ backupPath, digest, config, backupSize }) => {
  const sha256Path = `${backupPath}.sha256`;
  const manifestPath = `${backupPath}.json`;
  const timestamp = new Date().toISOString();
  const manifest = {
    backupFile: path.basename(backupPath),
    backupPath,
    createdAt: timestamp,
    backupPrefix: config.backupPrefix,
    sourceDatabase: config.databaseUrl ? resolveDatabaseName(config.databaseUrl) : 'database',
    compressionLevel: config.compressionLevel,
    retentionDays: config.retentionDays,
    bytes: backupSize,
    sha256: digest,
  };

  await fs.writeFile(sha256Path, `${digest}  ${path.basename(backupPath)}\n`, 'utf8');
  await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
};

const removeBackupArtifacts = async (backupPath) => {
  const artifacts = [backupPath, `${backupPath}.sha256`, `${backupPath}.json`];
  let removed = 0;

  for (const artifact of artifacts) {
    try {
      await fs.unlink(artifact);
      removed += 1;
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    }
  }

  return removed;
};

const collectBackups = async (backupDir, backupPrefix) => {
  let entries;
  try {
    entries = await fs.readdir(backupDir, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') {
      return [];
    }

    throw error;
  }

  const backups = [];

  for (const entry of entries) {
    if (!entry.isFile()) {
      continue;
    }

    if (!entry.name.startsWith(`${backupPrefix}-`) || !entry.name.endsWith('.dump')) {
      continue;
    }

    const fullPath = path.join(backupDir, entry.name);
    const stats = await fs.stat(fullPath);
    const checksum = await readTextIfExists(`${fullPath}.sha256`);

    backups.push({
      name: entry.name,
      path: fullPath,
      mtime: stats.mtime,
      size: stats.size,
      checksum: checksum ? checksum.trim().split(/\s+/)[0] : null,
    });
  }

  backups.sort((left, right) => right.mtime.getTime() - left.mtime.getTime());
  return backups;
};

const pruneBackups = async (config, { keepPath } = {}) => {
  const backups = await collectBackups(config.backupDir, config.backupPrefix);
  const cutoff = Date.now() - config.retentionDays * 24 * 60 * 60 * 1000;
  let removedCount = 0;

  for (const backup of backups) {
    if (keepPath && path.resolve(backup.path) === path.resolve(keepPath)) {
      continue;
    }

    if (backup.mtime.getTime() >= cutoff) {
      continue;
    }

    const removedArtifacts = await removeBackupArtifacts(backup.path);
    removedCount += 1;
    logger.info(
      { backup: backup.path, removedArtifacts },
      'Backup eliminado por retencion'
    );
  }

  return removedCount;
};

const verifyBackupFile = async (config, backupPath) => {
  await fs.access(backupPath);

  const digest = await readFileSha256(backupPath);
  const checksumPath = `${backupPath}.sha256`;
  const checksumContents = await readTextIfExists(checksumPath);

  if (checksumContents) {
    const expectedDigest = checksumContents.trim().split(/\s+/)[0];

    if (expectedDigest && expectedDigest !== digest) {
      throw new Error(
        `La suma sha256 no coincide para ${backupPath}. Esperado ${expectedDigest}, obtenido ${digest}`
      );
    }
  }

  await runCommand(config.restorePath, ['--list', backupPath], 'pg_restore');

  logger.info(
    {
      backupPath,
      sha256: digest,
    },
    'Verificacion de integridad completada'
  );

  return digest;
};

const createBackup = async () => {
  const config = resolveBackupConfig({ requireDatabaseUrl: true });
  await fs.mkdir(config.backupDir, { recursive: true });

  const timestamp = formatTimestamp(new Date());
  const backupFileName = `${config.backupPrefix}-${timestamp}.dump`;
  const backupPath = path.join(config.backupDir, backupFileName);

  await runCommand(config.dumpPath, [
    '--dbname',
    config.databaseUrl,
    '--format=custom',
    '-Z',
    String(config.compressionLevel),
    '--file',
    backupPath,
    '--no-owner',
    '--no-acl',
    '--verbose',
  ], 'pg_dump');

  const backupStats = await fs.stat(backupPath);
  const digest = await readFileSha256(backupPath);
  await writeBackupSidecars({
    backupPath,
    digest,
    config,
    backupSize: backupStats.size,
  });
  await verifyBackupFile(config, backupPath);

  const removedCount = await pruneBackups(config, { keepPath: backupPath });

  logger.info(
    {
      backupPath,
      sha256: digest,
      retentionDays: config.retentionDays,
      removedCount,
    },
    'Backup PostgreSQL completado'
  );
};

const listBackups = async () => {
  const config = resolveBackupConfig({ requireDatabaseUrl: false });
  const backups = await collectBackups(config.backupDir, config.backupPrefix);

  if (backups.length === 0) {
    logger.info({ backupDir: config.backupDir }, 'No hay backups disponibles');
    return;
  }

  for (const backup of backups) {
    logger.info(
      {
        file: backup.path,
        size: formatBytes(backup.size),
        updatedAt: backup.mtime.toISOString(),
        sha256: backup.checksum || 'sin checksum',
      },
      'Backup disponible'
    );
  }
};

const pruneOnly = async () => {
  const config = resolveBackupConfig({ requireDatabaseUrl: false });
  const removedCount = await pruneBackups(config);

  logger.info(
    {
      backupDir: config.backupDir,
      retentionDays: config.retentionDays,
      removedCount,
    },
    'Limpieza de backups completada'
  );
};

const verifyExistingBackup = async () => {
  const config = resolveBackupConfig({ requireDatabaseUrl: false });
  let backupFile = commandArg;

  if (!backupFile) {
    const backups = await collectBackups(config.backupDir, config.backupPrefix);

    if (backups.length === 0) {
      throw new Error('No hay backups disponibles para verificar');
    }

    backupFile = backups[0].path;
  }

  const resolvedBackupFile = path.resolve(process.cwd(), backupFile);
  await verifyBackupFile(config, resolvedBackupFile);
};

const restoreBackup = async () => {
  const backupFile = commandArg;

  if (!backupFile) {
    throw new Error('Debes indicar el archivo de backup a restaurar');
  }

  const config = resolveRestoreConfig();
  const resolvedBackupFile = path.resolve(process.cwd(), backupFile);

  await fs.access(resolvedBackupFile);

  await runCommand(config.restorePath, [
    '--dbname',
    config.databaseUrl,
    '--clean',
    '--if-exists',
    '--no-owner',
    '--no-acl',
    '--exit-on-error',
    '--single-transaction',
    '--verbose',
    resolvedBackupFile,
  ], 'pg_restore');

  logger.info({ backupFile: resolvedBackupFile }, 'Restauracion PostgreSQL completada');
};

const printUsage = () => {
  console.log('Uso: node scripts/postgres-backup.js <backup|verify|list|prune|restore> [archivo.dump]');
  console.log('');
  console.log('Comandos:');
  console.log('  backup   Crea un backup comprimido y aplica retencion');
  console.log('  verify   Verifica checksum y legibilidad del backup mas reciente o indicado');
  console.log('  list     Lista los backups disponibles');
  console.log('  prune    Limpia backups antiguos segun retencion');
  console.log('  restore  Restaura un backup custom de PostgreSQL');
};

const main = async () => {
  if (command === '--help' || command === '-h' || command === 'help') {
    printUsage();
    return;
  }

  if (command === 'backup') {
    await createBackup();
    return;
  }

  if (command === 'list') {
    await listBackups();
    return;
  }

  if (command === 'verify') {
    await verifyExistingBackup();
    return;
  }

  if (command === 'prune') {
    await pruneOnly();
    return;
  }

  if (command === 'restore') {
    await restoreBackup();
    return;
  }

  printUsage();
  throw new Error(`Comando no reconocido: ${command}`);
};

main()
  .catch((error) => {
    logger.error({ err: error }, 'Operacion de backups fallo');
    process.exitCode = 1;
  });
