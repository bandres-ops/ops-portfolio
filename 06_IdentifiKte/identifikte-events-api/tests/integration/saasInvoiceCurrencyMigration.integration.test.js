import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { Client } = require('pg');
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const migrationSql = fs.readFileSync(path.join(projectRoot, 'db/migrations/0115_saas_invoice_currency_v1/up.sql'), 'utf8');

let client;
let schemaName;

const getSafeTestDatabaseUrl = () => {
  const testUrl = process.env.TEST_DATABASE_URL;
  if (process.env.NODE_ENV !== 'test' || !testUrl || testUrl !== process.env.DATABASE_URL) {
    throw new Error('SaaS invoice currency migration test requires identical test DATABASE_URL values.');
  }
  const target = new URL(testUrl);
  if (!['127.0.0.1', 'localhost'].includes(target.hostname) || target.port !== '5433' || target.pathname !== '/identifikte_test') {
    throw new Error('Refusing SaaS invoice migration test outside local identifikte_test.');
  }
  return testUrl;
};

beforeEach(async () => {
  client = new Client({ connectionString: getSafeTestDatabaseUrl() });
  await client.connect();
  schemaName = `saas_invoice_currency_${Date.now()}_${Math.floor(Math.random() * 1_000_000)}`;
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

describe('0115 SaaS invoice currency migration', () => {
  it('adds a nullable currency to a fresh invoices table without assigning a default', async () => {
    await client.query('CREATE TABLE invoices (id integer PRIMARY KEY, amount numeric NOT NULL, status text NOT NULL)');
    await client.query(migrationSql);
    const column = await client.query("SELECT is_nullable, column_default FROM information_schema.columns WHERE table_schema = $1 AND table_name = 'invoices' AND column_name = 'currency'", [schemaName]);
    expect(column.rows[0]).toEqual({ is_nullable: 'YES', column_default: null });
    await client.query("INSERT INTO invoices (id, amount, status, currency) VALUES (1, 12.5, 'draft', 'ARS')");
    expect((await client.query('SELECT amount, currency FROM invoices WHERE id = 1')).rows[0]).toEqual({ amount: '12.5', currency: 'ARS' });
  });

  it('preserves paid and pending historical amounts with UNKNOWN currency, and allows explicit currency on new invoices', async () => {
    await client.query('CREATE TABLE invoices (id integer PRIMARY KEY, amount numeric NOT NULL, status text NOT NULL)');
    await client.query("INSERT INTO invoices (id, amount, status) VALUES (1, 100, 'paid'), (2, 20, 'pending')");
    await client.query(migrationSql);
    await client.query(migrationSql);
    await client.query("INSERT INTO invoices (id, amount, status, currency) VALUES (3, 30, 'draft', 'USD')");

    const result = await client.query('SELECT id, amount, status, currency FROM invoices ORDER BY id');
    expect(result.rows).toEqual([
      { id: 1, amount: '100', status: 'paid', currency: null },
      { id: 2, amount: '20', status: 'pending', currency: null },
      { id: 3, amount: '30', status: 'draft', currency: 'USD' },
    ]);
  });
});
