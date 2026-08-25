require('dotenv').config();

const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const db = require('../src/config/database');
const { logger } = require('../src/config/logger');

// Use the raw pool directly — migrations are system-level operations
// that must bypass the tenant-aware query wrapper.
const pool = db.rawPool;

const MIGRATIONS_DIR = path.join(__dirname, '..', 'db', 'migrations');
const TRACKING_TABLE = 'schema_migrations';

const command = (process.argv[2] || 'up').toLowerCase();
const commandArg = process.argv[3];

const migrationDirs = async () => {
  const entries = await fs.readdir(MIGRATIONS_DIR, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory() && /^\d{4}[a-z]?_[a-z0-9_]+$/i.test(entry.name))
    .map((entry) => entry.name)
    .sort();
};

const filePath = (version, fileName) => path.join(MIGRATIONS_DIR, version, fileName);

const readMigration = async (version, direction) => {
  const sql = await fs.readFile(filePath(version, `${direction}.sql`), 'utf8');
  return sql.trim();
};

const checksum = (content) => crypto.createHash('sha256').update(content).digest('hex');

const ensureTrackingTable = async (client) => {
  await client.query(`
    CREATE TABLE IF NOT EXISTS ${TRACKING_TABLE} (
      version VARCHAR(255) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      checksum VARCHAR(64) NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
};

const loadAppliedMigrations = async (client) => {
  await ensureTrackingTable(client);
  const result = await client.query(
    `SELECT version, name, checksum, applied_at FROM ${TRACKING_TABLE} ORDER BY version ASC`
  );
  return result.rows;
};

const withClient = async (fn) => {
  const client = await pool.connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
};

const applyMigration = async (client, version) => {
  const name = version.replace(/^\d{4}_/, '');
  const sql = await readMigration(version, 'up');
  const hash = checksum(sql);

  if (!sql) {
    throw new Error(`Migration ${version} has an empty up.sql file`);
  }

  await client.query('BEGIN');
  try {
    await client.query(sql);
    await client.query(
      `INSERT INTO ${TRACKING_TABLE} (version, name, checksum) VALUES ($1, $2, $3)`,
      [version, name, hash]
    );
    await client.query('COMMIT');
    logger.info({ version }, 'Migration applied');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
};

const revertMigration = async (client, version) => {
  const sql = await readMigration(version, 'down');
  if (!sql) {
    throw new Error(`Migration ${version} has an empty down.sql file`);
  }

  await client.query('BEGIN');
  try {
    await client.query(sql);
    await client.query(`DELETE FROM ${TRACKING_TABLE} WHERE version = $1`, [version]);
    await client.query('COMMIT');
    logger.info({ version }, 'Migration reverted');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
};

const runUp = async () => {
  await withClient(async (client) => {
    const migrations = await migrationDirs();
    const applied = await loadAppliedMigrations(client);
    const appliedMap = new Map(applied.map((row) => [row.version, row]));

    for (const version of migrations) {
      const sql = await readMigration(version, 'up');
      const hash = checksum(sql);
      const alreadyApplied = appliedMap.get(version);

      if (alreadyApplied) {
        if (alreadyApplied.checksum !== hash) {
          logger.warn(`Migration ${version} checksum changed. Updating checksum.`);
          await client.query(`UPDATE schema_migrations SET checksum = $1 WHERE version = $2`, [hash, version]);
        }
        continue;
      }

      await applyMigration(client, version);
    }
  });
};

const runDown = async (targetCount) => {
  await withClient(async (client) => {
    const applied = await loadAppliedMigrations(client);
    const migrationsToRevert = [...applied].reverse();

    const count =
      targetCount === 'all'
        ? migrationsToRevert.length
        : Math.max(0, Number.parseInt(targetCount || '1', 10));

    for (const row of migrationsToRevert.slice(0, count)) {
      await revertMigration(client, row.version);
    }
  });
};

const runStatus = async () => {
  await withClient(async (client) => {
    const migrations = await migrationDirs();
    const applied = await loadAppliedMigrations(client);
    const appliedMap = new Map(applied.map((row) => [row.version, row]));

    const lines = migrations.map(async (version) => {
      const sql = await readMigration(version, 'up');
      const hash = checksum(sql);
      const appliedRow = appliedMap.get(version);

      if (!appliedRow) {
        return `${version}  pending`;
      }

      const checksumLabel = appliedRow.checksum === hash ? 'ok' : 'checksum-mismatch';
      const appliedAt = new Date(appliedRow.applied_at).toISOString();
      return `${version}  applied  ${checksumLabel}  ${appliedAt}`;
    });

    const resolved = await Promise.all(lines);
    resolved.forEach((line) => console.log(line));
  });
};

const runReset = async () => {
  await runDown('all');
  await runUp();
};

const main = async () => {
  if (!['up', 'down', 'status', 'reset'].includes(command)) {
    throw new Error(
      'Usage: node scripts/migrate.js <up|down|status|reset> [count|all]'
    );
  }

  if (command === 'up') {
    await runUp();
  } else if (command === 'down') {
    await runDown(commandArg || '1');
  } else if (command === 'status') {
    await runStatus();
  } else if (command === 'reset') {
    await runReset();
  }
};

main()
  .catch((error) => {
    logger.error({ err: error }, 'Migration failed');
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
