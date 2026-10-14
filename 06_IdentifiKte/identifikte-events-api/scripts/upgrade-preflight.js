#!/usr/bin/env node
'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { Client } = require('pg');
const { buildMigrationCatalog, MIGRATION_COMPATIBILITY_ALIASES } = require('./migrationCatalog');
const { checksum } = require('./migrationChecksum');

const migrationsDir = path.join(__dirname, '..', 'db', 'migrations');
const sanitizeTarget = (value) => {
  const url = new URL(value);
  return { protocol: url.protocol, host: url.hostname, port: url.port || '(default)', database: decodeURIComponent(url.pathname.slice(1)), user: decodeURIComponent(url.username) };
};
const readCatalog = async () => {
  const names = (await fs.readdir(migrationsDir, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  return Promise.all(buildMigrationCatalog(names).map(async (version) => ({
    version,
    checksum: checksum((await fs.readFile(path.join(migrationsDir, version, 'up.sql'), 'utf8')).trim()),
  })));
};
const evaluateHistory = ({ databaseUrl, rows, catalog }) => {
  if (!rows.length) throw new Error('FAIL CLOSED: schema_migrations está vacía; no se puede confirmar si el historial existente fue reconciliado.');
  const byVersion = new Map(catalog.map((item) => [item.version, item]));
  const canonical = (version) => MIGRATION_COMPATIBILITY_ALIASES[version] || version;
  const unknown = rows.filter((row) => !byVersion.has(canonical(row.version)));
  if (unknown.length) throw new Error(`FAIL CLOSED: versiones aplicadas desconocidas: ${unknown.map((row) => row.version).join(', ')}`);
  const divergent = rows.filter((row) => byVersion.get(canonical(row.version)).checksum !== row.checksum);
  if (divergent.length) throw new Error(`FAIL CLOSED: checksums divergentes: ${divergent.map((row) => row.version).join(', ')}`);
  const applied = new Set(rows.map((row) => canonical(row.version)));
  const appliedPositions = [...applied].map((version) => catalog.findIndex((item) => item.version === version));
  const lastApplied = Math.max(...appliedPositions);
  const gap = catalog.slice(0, lastApplied + 1).find((item) => !applied.has(item.version));
  if (gap) throw new Error(`FAIL CLOSED: historial no contiguo; ${gap.version} está pendiente antes de una migración ya aplicada.`);
  const pending = catalog.filter((item) => !applied.has(item.version)).map((item) => item.version);
  return {
    target: sanitizeTarget(databaseUrl),
    applied: rows.map((row) => ({ version: row.version, name: row.name, checksum: row.checksum, appliedAt: row.applied_at })),
    pending,
    migration0044: {
      present: catalog.some((item) => item.version.startsWith('0044_')),
      applied: rows.some((row) => canonical(row.version).startsWith('0044_')),
      checksum: catalog.find((item) => item.version.startsWith('0044_'))?.checksum || null,
    },
    status: 'PREFLIGHT_OK_READ_ONLY',
  };
};
const preflight = async (databaseUrl) => {
  if (!databaseUrl) throw new Error('DATABASE_URL es requerido para el preflight.');
  const client = new Client({ connectionString: databaseUrl });
  const catalog = await readCatalog();
  try {
    await client.connect();
    const table = await client.query("SELECT to_regclass('public.schema_migrations') AS name");
    if (!table.rows[0].name) throw new Error('FAIL CLOSED: schema_migrations no existe; historial desconocido.');
    const { rows } = await client.query('SELECT version, name, checksum, applied_at FROM schema_migrations ORDER BY version');
    const result = evaluateHistory({ databaseUrl, rows, catalog });
    console.log(JSON.stringify(result, null, 2));
    return result;
  } finally { await client.end(); }
};
if (require.main === module) preflight(process.env.DATABASE_URL).catch((error) => { console.error(error.message); process.exitCode = 1; });
module.exports = { preflight, sanitizeTarget, readCatalog, evaluateHistory };
