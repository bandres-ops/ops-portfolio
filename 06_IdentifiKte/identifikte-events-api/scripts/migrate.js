require('dotenv').config();

const fs = require('fs/promises');
const path = require('path');
const db = require('../src/config/database');
const { logger } = require('../src/config/logger');
const {
  LEGACY_MIGRATION_NAMES,
  MIGRATION_COMPATIBILITY_ALIASES,
  canonicalMigrationVersion,
  buildMigrationCatalog,
  validateMigrationStructure,
} = require('./migrationCatalog');
const {
  getMigrationExecutionState,
  buildRollbackPlan,
} = require('./migrationState');
const { checksum, assertMigrationChecksum } = require('./migrationChecksum');

// Use the raw pool directly — migrations are system-level operations
// that must bypass the tenant-aware query wrapper.
const pool = db.rawPool;

const MIGRATIONS_DIR = path.join(__dirname, '..', 'db', 'migrations');
const TRACKING_TABLE = 'schema_migrations';
const MIGRATION_LOCK_KEY = 'identifikte:schema-migrations';

const command = (process.argv[2] || 'up').toLowerCase();
const commandArg = process.argv[3];
const commandOptions = process.argv.slice(4);

const migrationDirs = async () => {
  const entries = await fs.readdir(MIGRATIONS_DIR, { withFileTypes: true });
  const discovered = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  const descriptors = await Promise.all(discovered.map(async (name) => {
    const dir = path.join(MIGRATIONS_DIR, name);
    let metadata = null;
    try {
      metadata = JSON.parse(await fs.readFile(path.join(dir, 'metadata.json'), 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw new Error(`Migration ${name} has unreadable metadata.json: ${error.message}`);
      }
    }
    return {
      name,
      hasUp: await fs.stat(path.join(dir, 'up.sql')).then(() => true).catch(() => false),
      hasDown: await fs.stat(path.join(dir, 'down.sql')).then(() => true).catch(() => false),
      metadata,
    };
  }));

  validateMigrationStructure(descriptors);
  return buildMigrationCatalog(discovered);
};

const filePath = (version, fileName) => path.join(MIGRATIONS_DIR, version, fileName);

const readMigration = async (version, direction) => {
  const sql = await fs.readFile(filePath(canonicalMigrationVersion(version), `${direction}.sql`), 'utf8');
  return sql.trim();
};

const readMigrationMetadata = async (version) => {
  try {
    return JSON.parse(await fs.readFile(filePath(canonicalMigrationVersion(version), 'metadata.json'), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new Error(`Migration ${version} has unreadable metadata.json: ${error.message}`);
  }
};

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
    `SELECT version, name, checksum, applied_at FROM ${TRACKING_TABLE}`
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

const withMigrationLock = async (client, fn) => {
  await client.query('SELECT pg_advisory_lock(hashtext($1))', [MIGRATION_LOCK_KEY]);
  try {
    return await fn();
  } finally {
    await client.query('SELECT pg_advisory_unlock(hashtext($1))', [MIGRATION_LOCK_KEY]);
  }
};

const hasColumn = async (client, tableName, columnName) => {
  const result = await client.query(
    `SELECT 1 FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name = $1 AND column_name = $2`,
    [tableName, columnName]
  );
  return result.rows.length > 0;
};

const hasTable = async (client, tableName) => {
  const result = await client.query(`SELECT to_regclass($1) IS NOT NULL AS present`, [tableName]);
  return result.rows[0]?.present === true;
};

const hasRows = async (client, tableName) => {
  const result = await client.query(`SELECT EXISTS (SELECT 1 FROM ${tableName}) AS present`);
  return result.rows[0]?.present === true;
};

const legacyDisposition = async (client, version) => {
  // Keep database-state decisions here; the catalog only owns discovery,
  // identity and ordering of the historical three-digit migrations.
  if (version === '038_financial_redesign') {
    // 038 contains an irreversible financial backfill and is superseded by the
    // additive 0057 metadata migration. Never execute it automatically.
    return { action: 'supersede', reason: 'financial backfill superseded by 0057' };
  }

  if (version === '039_simplify_plans') {
    const alreadyPresent = await hasTable(client, 'event_entitlements')
      && await hasColumn(client, 'plans', 'plan_code')
      && await hasColumn(client, 'plans', 'billing_mode');
    return alreadyPresent
      ? { action: 'supersede', reason: 'event entitlement and plan structures already exist' }
      : { action: 'apply' };
  }

  if (version === '040_registration_modes') {
    if (await hasColumn(client, 'events_base', 'registration_mode')) {
      return { action: 'supersede', reason: 'registration_mode already exists' };
    }
    if (await hasRows(client, 'events_base')) {
      throw new Error(
        '040_registration_modes requires manual review: events_base has rows but registration_mode is missing'
      );
    }
    return { action: 'apply' };
  }

  return { action: 'apply' };
};

const recordSupersededMigration = async (client, version, reason) => {
  const sql = await readMigration(version, 'up');
  await client.query(
    `INSERT INTO ${TRACKING_TABLE} (version, name, checksum)
     VALUES ($1, $2, $3)`,
    [version, `${version} (superseded: ${reason})`, checksum(sql)]
  );
  logger.info({ version, reason }, 'Migration recorded as superseded; SQL was not executed');
};

const verifyAppliedMigrationChecksum = async (row) => {
  const sql = await readMigration(row.version, 'up');
  assertMigrationChecksum({
    version: row.version,
    storedChecksum: row.checksum,
    filesystemContent: sql,
  });
};

const revertMigration = async (client, row) => {
  await verifyAppliedMigrationChecksum(row);
  const version = row.version;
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
  const stopBeforeVersion = process.env.TEST_MIGRATION_STOP_BEFORE || null;
  if (stopBeforeVersion) {
    const allowedTestStops = new Map([
      ['0128_mercadopago_financial_hardening', 'identifikte_ephemeral_release_history_0128_test'],
    ]);
    const allowedDatabase = allowedTestStops.get(stopBeforeVersion);
    if (process.env.NODE_ENV !== 'test' || !allowedDatabase) {
      throw new Error('TEST_MIGRATION_STOP_BEFORE is allowed only for the fixed local migration-history test target.');
    }
    const { validateTestDatabaseTarget } = require('./testDatabaseSafety');
    validateTestDatabaseTarget(process.env, { allowedDatabaseNames: new Set([allowedDatabase]) });
  }

  await withClient(async (client) => {
    await withMigrationLock(client, async () => {
      const migrations = await migrationDirs();
      const applied = await loadAppliedMigrations(client);
      const appliedMap = new Map(applied.map((row) => [row.version, row]));

      for (const version of migrations) {
      if (version === stopBeforeVersion) break;
      const sql = await readMigration(version, 'up');
      const hash = checksum(sql);
      const alreadyApplied = appliedMap.get(version)
        || appliedMap.get(Object.entries(MIGRATION_COMPATIBILITY_ALIASES).find(([, canonical]) => canonical === version)?.[0]);

        if (alreadyApplied) {
        if (alreadyApplied.checksum !== hash) {
          throw new Error(
            `Migration checksum drift detected for ${version}. `
            + `Database checksum: ${alreadyApplied.checksum}. `
            + `Filesystem checksum: ${hash}. `
            + 'Applied migrations are immutable; use the explicit reconcile-checksum command.'
          );
        }
          continue;
        }

      const disposition = LEGACY_MIGRATION_NAMES.has(version)
        ? await legacyDisposition(client, version)
        : { action: 'apply' };

        if (disposition.action === 'supersede') {
          await recordSupersededMigration(client, version, disposition.reason);
        } else {
          await applyMigration(client, version);
        }
      }
    });
  });
};

const runDown = async (targetCount) => {
  await withClient(async (client) => {
    await withMigrationLock(client, async () => {
      const migrations = await migrationDirs();
      const applied = await loadAppliedMigrations(client);
      const rollbackCatalog = [...migrations, ...Object.keys(MIGRATION_COMPATIBILITY_ALIASES)];
      const rollbackPlan = buildRollbackPlan(applied, targetCount, rollbackCatalog);

      rollbackPlan.superseded.forEach((row) => {
      logger.info({ version: row.version }, 'Skipping superseded migration during rollback');
      });

    // Validate every selected migration before executing the first down.sql.
      await Promise.all(rollbackPlan.selected.map((row) => verifyAppliedMigrationChecksum(row)));

      for (const row of rollbackPlan.selected) {
      const metadata = await readMigrationMetadata(row.version);
      if (metadata?.reversible === false) {
        throw new Error(
          `Migration ${row.version} is explicitly irreversible; rollback stopped safely before executing down.sql.`
        );
      }
      }

      for (const row of rollbackPlan.selected) await revertMigration(client, row);

      logger.info({ count: rollbackPlan.selected.length }, 'Rollback plan completed');
    });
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
      const state = getMigrationExecutionState(appliedRow).toLowerCase();
      return `${version}  ${state}  ${checksumLabel}  ${appliedAt}`;
    });

    const resolved = await Promise.all(lines);
    resolved.forEach((line) => console.log(line));
  });
};

const optionValue = (name) => {
  const prefix = `${name}=`;
  const option = commandOptions.find((value) => value.startsWith(prefix));
  return option ? option.slice(prefix.length) : null;
};

const runReconcileChecksum = async () => {
  const version = commandArg;
  const expectedDatabaseChecksum = optionValue('--db-checksum');
  const reason = optionValue('--reason');
  const confirmed = commandOptions.includes('--confirm');

  if (!version || !expectedDatabaseChecksum || !reason || !confirmed) {
    throw new Error(
      'Usage: node scripts/migrate.js reconcile-checksum <version> '
      + '--db-checksum=<current-db-checksum> --reason="..." --confirm'
    );
  }

  await withClient(async (client) => {
    const sql = await readMigration(version, 'up');
    const filesystemChecksum = checksum(sql);
    const result = await client.query(
      `SELECT version, name, checksum, applied_at FROM ${TRACKING_TABLE} WHERE version = $1`,
      [version]
    );
    const applied = result.rows[0];

    if (!applied) {
      throw new Error(`Migration ${version} no está aplicada; no corresponde reconciliar checksum.`);
    }

    console.log(JSON.stringify({
      version,
      databaseChecksum: applied.checksum,
      filesystemChecksum,
      reason,
    }, null, 2));

    if (applied.checksum !== expectedDatabaseChecksum) {
      throw new Error(
        `El checksum DB de ${version} cambió desde la auditoría: `
        + `esperado ${expectedDatabaseChecksum}, actual ${applied.checksum}. No se modificó nada.`
      );
    }

    if (applied.checksum === filesystemChecksum) {
      logger.info({ version, reason }, 'Migration checksum already reconciled');
      return;
    }

    await client.query(
      `UPDATE ${TRACKING_TABLE} SET checksum = $1 WHERE version = $2 AND checksum = $3`,
      [filesystemChecksum, version, expectedDatabaseChecksum]
    );
    logger.warn({ version, reason }, 'Migration checksum manually reconciled');
  });
};

const runReset = async () => {
  await runDown('all');
  await runUp();
};

const main = async () => {
  if (!['up', 'down', 'status', 'reset', 'reconcile-checksum'].includes(command)) {
    throw new Error(
      'Usage: node scripts/migrate.js <up|down|status|reset|reconcile-checksum> [count|all]'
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
  } else if (command === 'reconcile-checksum') {
    await runReconcileChecksum();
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
