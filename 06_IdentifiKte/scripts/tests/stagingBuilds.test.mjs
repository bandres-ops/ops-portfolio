import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
const project = fileURLToPath(new URL('../../', import.meta.url));
const targets = ['identifikte-admin', 'identifikte-attendee-web', 'identifikte-admin/staff-mobile'];
const selected = process.env.IDENTIFIKTE_BUILD_TARGET?.replace(/^06_IdentifiKte\//, '');
if (selected && !targets.includes(selected)) throw new Error('Unknown IDENTIFIKTE_BUILD_TARGET');
function build(target, mode, values) {
  const cwd = resolve(project, target);
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (key.startsWith('VITE_') || key === 'NODE_ENV') delete env[key];
  Object.assign(env, { VITE_APP_ENV: mode, VITE_API_URL: '', ...values });
  const result = spawnSync(process.execPath, [join(cwd, 'node_modules/vite/bin/vite.js'), 'build', '--mode', mode], { cwd, env, encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 * 1024 });
  assert.ifError(result.error);
  return { status: result.status, output: result.stdout + result.stderr };
}
for (const target of targets.filter((item) => !selected || selected === item)) {
  const cases = [
    ['staging valid', 'staging', { VITE_API_URL: 'https://api-staging.identifikte.example' }, null],
    ['production app rejected', 'staging', { VITE_API_URL: 'https://api.identifikte.app' }, /producción/],
    ['production com rejected', 'staging', { VITE_API_URL: 'https://API.IDENTIFIKTE.COM.:443/api' }, /producción/],
    ['production Render rejected', 'staging', { VITE_API_URL: 'https://identifikte-events-api.onrender.com' }, /producción/],
    ['missing URL rejected', 'staging', {}, /VITE_API_URL/],
    ['invalid URL rejected', 'staging', { VITE_API_URL: 'not-a-url' }, /URL absoluta válida/],
    ['credentials rejected', 'staging', { VITE_API_URL: 'https://user:synthetic@example.com' }, /credenciales/],
    ['missing staging marker rejected', 'staging', { VITE_APP_ENV: '', VITE_API_URL: 'https://api-stage.example' }, /VITE_APP_ENV/],
    ['production preserved', 'production', { VITE_API_URL: 'https://api.identifikte.app' }, null],
    ['production default preserved', 'production', {}, null],
  ];
  for (const [name, mode, values, error] of cases) test(`${target}: ${name}`, () => {
    const result = build(target, mode, values);
    if (error) { assert.notEqual(result.status, 0, result.output); assert.match(result.output, error); }
    else assert.equal(result.status, 0, result.output);
  });
}
