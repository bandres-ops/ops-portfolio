const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PRODUCTION_API_HOSTS, validateBuildApiConfig } = require('../stagingApiConfig.cjs');
const check = (value, extra = {}) => validateBuildApiConfig('staging', { VITE_APP_ENV: 'staging', VITE_API_URL: value, ...extra });
for (const host of PRODUCTION_API_HOSTS) {
  for (const value of [`https://${host}`, `https://${host.toUpperCase()}.:443/v1`, `https://child.${host}`, `https://%${host.charCodeAt(0).toString(16)}${host.slice(1)}`]) {
    test(`reject production alias ${value}`, () => assert.throws(() => check(value), /producción/));
  }
}
for (const value of [undefined, '', '   ']) test(`require URL ${JSON.stringify(value)}`, () => assert.throws(() => check(value), /requiere/));
for (const value of ['not-a-url', '/api', 'https:api-staging.identifikte.com', 'https:///api-staging.identifikte.com', 'http://api-staging.identifikte.com', 'ftp://example.com', 'https://user:secret@example.com', 'https://api-stage.example/?key=value', 'https://api-stage.example/#api', 'https://api-stage.example/?', 'https://api-stage.example/#', ' https://api-stage.example ', 'https://localhost', 'https://foo.localhost', 'https://127.0.0.1', 'https://127.1', 'https://2130706433', 'https://0x7f000001', 'https://[::1]', 'https://[::ffff:127.0.0.1]', 'https://10.0.2.2', 'https://api.internal', 'https://invalid_host.example']) {
  test(`reject invalid or local URL ${value}`, () => assert.throws(() => check(value), /API config/));
}
test('require the staging environment marker', () => assert.throws(() => check('https://api-staging.identifikte.com', { VITE_APP_ENV: undefined }), /VITE_APP_ENV/));
test('enforce staging policy even with the default production Vite mode', () => assert.throws(() => validateBuildApiConfig('production', { VITE_APP_ENV: 'staging', VITE_API_URL: 'https://api.identifikte.app' }), /producción/));
for (const value of ['https://api-staging.identifikte.com', 'https://api-staging.identifikte.example:8443/backend', 'https://api.identifikte.app.testing.example', 'https://api-stage.example/api.identifikte.app']) test(`allow remote staging URL ${value}`, () => assert.doesNotThrow(() => check(value)));
for (const host of PRODUCTION_API_HOSTS) test(`preserve production ${host}`, () => assert.doesNotThrow(() => validateBuildApiConfig('production', { VITE_API_URL: `https://${host}` }, { requireProductionHttps: true })));
test('preserve production default and development', () => {
  assert.doesNotThrow(() => validateBuildApiConfig('production', {}, { requireProductionHttps: true }));
  assert.doesNotThrow(() => validateBuildApiConfig('development', { VITE_API_URL: 'http://localhost:3000' }));
  assert.throws(() => validateBuildApiConfig('production', { VITE_API_URL: 'http://api.identifikte.app' }, { requireProductionHttps: true }), /HTTPS/);
});
