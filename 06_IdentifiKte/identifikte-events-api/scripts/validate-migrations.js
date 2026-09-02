const fs = require('fs/promises');
const path = require('path');
const {
  buildMigrationCatalog,
  validateMigrationStructure,
} = require('./migrationCatalog');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'db', 'migrations');

const validateMigrations = async () => {
  const entries = await fs.readdir(MIGRATIONS_DIR, { withFileTypes: true });
  const names = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const descriptors = await Promise.all(names.map(async (name) => {
    const dir = path.join(MIGRATIONS_DIR, name);
    let metadata = null;
    try {
      metadata = JSON.parse(await fs.readFile(path.join(dir, 'metadata.json'), 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw new Error(`${name}: invalid metadata.json (${error.message})`);
    }
    return {
      name,
      hasUp: await fs.stat(path.join(dir, 'up.sql')).then(() => true).catch(() => false),
      hasDown: await fs.stat(path.join(dir, 'down.sql')).then(() => true).catch(() => false),
      metadata,
    };
  }));

  validateMigrationStructure(descriptors);
  const catalog = buildMigrationCatalog(names);
  console.log(`Migration integrity OK: ${catalog.length} migrations validated.`);
  console.log(catalog.join('\n'));
};

validateMigrations().catch((error) => {
  console.error(`Migration integrity failed: ${error.message}`);
  process.exitCode = 1;
});
