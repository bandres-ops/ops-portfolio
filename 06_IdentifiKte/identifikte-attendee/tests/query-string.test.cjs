const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { patchSource, PATCHED, hash } = require('../scripts/patch-query-string.cjs');
const queryString = require('query-string');

test('decodes names, unicode, arrays and plus signs with the installed dependency', () => {
  const parsed = queryString.parse('name=Ana%20Paula&city=C%C3%B3rdoba&tag=uno&tag=dos&space=a+b');
  assert.equal(parsed.name, 'Ana Paula');
  assert.equal(parsed.city, 'Córdoba');
  assert.deepEqual(parsed.tag, ['uno', 'dos']);
  assert.equal(parsed.space, 'a b');
});

test('parses a login/deep-link query and round-trips reserved characters', () => {
  const input = { returnTo: '/wallet?tab=cards', code: 'one+two&three' };
  assert.deepEqual({ ...queryString.parse(queryString.stringify(input)) }, input);
  assert.equal(queryString.parseUrl('identifikte://login?name=Ana%20Paula').query.name, 'Ana Paula');
});

test('handles malformed percent encoding without throwing or spinning', () => {
  for (const input of ['name=%', 'name=%E0%A4%A', 'name=%C0%AF', 'name=%ZZ']) {
    assert.doesNotThrow(() => queryString.parse(input));
  }
});

test('installation is idempotent and unknown/tampered dependency content fails closed', () => {
  const source = readFileSync(require.resolve('query-string'), 'utf8');
  assert.equal(hash(source), PATCHED);
  assert.equal(patchSource(source), source);
  assert.throws(() => patchSource(source + '\n/* unexpected change */'), /Unknown query-string source/);
});
