import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import config from '../stagingApiConfig.cjs';
const project = fileURLToPath(new URL('../../', import.meta.url));
const selected = process.env.IDENTIFIKTE_BUILD_TARGET?.replace(/^06_IdentifiKte\//, '');
for (const target of ['identifikte-admin', 'identifikte-attendee-web', 'identifikte-admin/staff-mobile'].filter((name) => !selected || name === selected)) {
  test(`${target}: validate effective Vite env files and process precedence`, async () => {
    const { loadEnv } = await import(pathToFileURL(join(project, target, 'node_modules/vite/dist/node/index.js')));
    const dir = mkdtempSync(join(tmpdir(), 'identifikte-f05-'));
    const keys = ['VITE_API_URL', 'VITE_APP_ENV'];
    const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
    try {
      for (const key of keys) delete process.env[key];
      const check = () => config.validateBuildApiConfig('staging', loadEnv('staging', dir, ''));
      assert.throws(check, /requiere/);
      writeFileSync(join(dir, '.env'), 'VITE_APP_ENV=staging\nVITE_API_URL=https://api.identifikte.app\n');
      assert.throws(check, /producción/);
      writeFileSync(join(dir, '.env.local'), 'VITE_API_URL=https://api-staging.identifikte.com\n');
      assert.doesNotThrow(check);
      writeFileSync(join(dir, '.env.staging'), 'VITE_API_URL=https://identifikte-events-api.onrender.com\n');
      assert.throws(check, /producción/);
      writeFileSync(join(dir, '.env.staging.local'), 'VITE_API_URL=https://api.identifikte.com\n');
      assert.throws(check, /producción/);
      process.env.VITE_API_URL = 'https://api-staging.identifikte.example';
      assert.doesNotThrow(check);
      process.env.VITE_API_URL = 'https://api.identifikte.app';
      assert.throws(check, /producción/);
      process.env.VITE_API_URL = '';
      assert.throws(check, /requiere/);
    } finally {
      for (const key of keys) if (previous[key] === undefined) delete process.env[key]; else process.env[key] = previous[key];
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
