const { spawnSync } = require('node:child_process');
const { URL } = require('node:url');
require('dotenv').config();

const databaseUrl = process.env.DATABASE_URL || '';
if (process.env.APP_ENV !== 'staging') throw new Error('staging:reset solo puede ejecutarse con APP_ENV=staging');
if (process.env.STAGING_RESET_CONFIRM !== 'YES_STAGING_RESET') throw new Error('Falta STAGING_RESET_CONFIRM=YES_STAGING_RESET');

const parsed = new URL(databaseUrl);
if (!/staging/i.test(`${parsed.hostname}/${parsed.pathname}`)) {
  throw new Error('La DATABASE_URL no parece pertenecer a una base de staging; reset cancelado');
}

const { rawPool } = require('../src/config/database');
(async () => {
  try {
    await rawPool.query('DROP SCHEMA public CASCADE');
    await rawPool.query('CREATE SCHEMA public');
    const result = spawnSync(process.execPath, ['scripts/migrate.js', 'up'], { stdio: 'inherit', env: process.env });
    if (result.status !== 0) process.exitCode = result.status || 1;
  } finally {
    await rawPool.end();
  }
})().catch((error) => {
  console.error(`Staging reset falló: ${error.message}`);
  process.exitCode = 1;
});
