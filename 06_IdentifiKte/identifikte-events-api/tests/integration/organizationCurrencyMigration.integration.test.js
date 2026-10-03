import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { Client } = require('pg');
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const migrationSql = fs.readFileSync(
  path.join(projectRoot, 'db/migrations/0114_organization_currency_v1/up.sql'),
  'utf8'
);

let client;
let schemaName;

const getSafeTestDatabaseUrl = () => {
  const testUrl = process.env.TEST_DATABASE_URL;
  const databaseUrl = process.env.DATABASE_URL;
  if (process.env.NODE_ENV !== 'test' || !testUrl || testUrl !== databaseUrl) {
    throw new Error('Organization currency migration tests require identical test DATABASE_URL values.');
  }

  const target = new URL(testUrl);
  if (!['127.0.0.1', 'localhost'].includes(target.hostname)
      || target.port !== '5433'
      || target.pathname !== '/identifikte_test') {
    throw new Error('Refusing organization currency migration tests outside local identifikte_test.');
  }
  return testUrl;
};

beforeEach(async () => {
  client = new Client({ connectionString: getSafeTestDatabaseUrl() });
  await client.connect();
  schemaName = `org_currency_${Date.now()}_${Math.floor(Math.random() * 1_000_000)}`;
  await client.query(`CREATE SCHEMA ${schemaName}`);
  await client.query(`SET search_path TO ${schemaName}`);
});

afterEach(async () => {
  if (client) {
    await client.query('RESET search_path');
    await client.query(`DROP SCHEMA IF EXISTS ${schemaName} CASCADE`);
    await client.end();
    client = null;
  }
});

afterAll(async () => {
  if (client) await client.end();
});

describe('0114 organization currency migration', () => {
  it('backfills old organizations, applies ARS by default, and accepts product currencies', async () => {
    await client.query('CREATE TABLE organizations (id integer PRIMARY KEY, name text NOT NULL)');
    await client.query("INSERT INTO organizations (id, name) VALUES (1, 'Legacy org')");
    await client.query(migrationSql);

    const schema = await client.query(`
      SELECT data_type, character_maximum_length, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_schema = $1 AND table_name = 'organizations' AND column_name = 'currency'
    `, [schemaName]);
    expect(schema.rows[0]).toMatchObject({
      data_type: 'character varying',
      character_maximum_length: 3,
      is_nullable: 'NO',
    });
    expect(schema.rows[0].column_default).toContain('ARS');

    const legacy = await client.query('SELECT currency FROM organizations WHERE id = 1');
    expect(legacy.rows[0].currency).toBe('ARS');
    await client.query("INSERT INTO organizations (id, name) VALUES (2, 'Default org')");
    await client.query("INSERT INTO organizations (id, name, currency) VALUES (3, 'MX org', 'MXN'), (4, 'USD org', 'USD'), (5, 'COP org', 'COP'), (6, 'CLP org', 'CLP'), (7, 'EUR org', 'EUR')");
    const values = await client.query('SELECT id, currency FROM organizations ORDER BY id');
    expect(values.rows.map((row) => row.currency)).toEqual(['ARS', 'ARS', 'MXN', 'USD', 'COP', 'CLP', 'EUR']);
  });

  it('preserves configured values in a compatible pre-existing column and leaves transaction currencies alone', async () => {
    await client.query(`
      CREATE TABLE organizations (
        id integer PRIMARY KEY,
        name text NOT NULL,
        currency VARCHAR(10) DEFAULT 'ARS'
      );
      CREATE TABLE registrations_base (currency VARCHAR(10));
      CREATE TABLE financial_ledger_entries (currency VARCHAR(10));
      CREATE TABLE payments (currency VARCHAR(10), amount NUMERIC);
      CREATE TABLE wallets (currency VARCHAR(10), balance NUMERIC);
      INSERT INTO organizations (id, name, currency) VALUES
        (1, 'MX org', 'MXN'), (2, 'EUR org', 'EUR'), (3, 'Legacy null org', NULL);
      INSERT INTO registrations_base VALUES ('USD');
      INSERT INTO financial_ledger_entries VALUES ('CLP');
      INSERT INTO payments VALUES ('ARS', 100), ('USD', 20);
      INSERT INTO wallets VALUES ('ARS', 100), ('USD', 20);
    `);

    await client.query(migrationSql);

    const organizations = await client.query('SELECT id, currency FROM organizations ORDER BY id');
    expect(organizations.rows.map((row) => row.currency)).toEqual(['MXN', 'EUR', 'ARS']);
    expect((await client.query('SELECT currency FROM registrations_base')).rows[0].currency).toBe('USD');
    expect((await client.query('SELECT currency FROM financial_ledger_entries')).rows[0].currency).toBe('CLP');

    await client.query("UPDATE organizations SET currency = 'EUR' WHERE id = 1");
    expect((await client.query('SELECT currency FROM registrations_base')).rows[0].currency).toBe('USD');
    expect((await client.query('SELECT currency FROM financial_ledger_entries')).rows[0].currency).toBe('CLP');
    expect((await client.query('SELECT currency, amount FROM payments ORDER BY currency')).rows).toEqual([
      { currency: 'ARS', amount: '100' }, { currency: 'USD', amount: '20' },
    ]);
    expect((await client.query('SELECT currency, balance FROM wallets ORDER BY currency')).rows).toEqual([
      { currency: 'ARS', balance: '100' }, { currency: 'USD', balance: '20' },
    ]);
  });

  it('fails clearly on an incompatible existing column without changing its values', async () => {
    await client.query(`
      CREATE TABLE organizations (id integer PRIMARY KEY, currency TEXT);
      INSERT INTO organizations VALUES (1, 'MXN');
    `);

    await expect(client.query(migrationSql)).rejects.toThrow(/must be VARCHAR, found text/);
    expect((await client.query('SELECT currency FROM organizations WHERE id = 1')).rows[0].currency).toBe('MXN');
  });
});
