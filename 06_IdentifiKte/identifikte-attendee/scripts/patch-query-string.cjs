const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const PRISTINE = 'caa3f2c8b45dfe1e91db22ae10743af68de8d96f26515132bb52485ec0f037fa';
const PATCHED = '87bbf8dc317b041527c24d5462df15f3f4823b4ac8435749d4c919bfcba96494';
const hash = (source) => createHash('sha256').update(source).digest('hex');
const patchSource = (source) => {
  if (hash(source) === PATCHED) return source;
  if (hash(source) !== PRISTINE) throw new Error('Unknown query-string source; review compatibility before installing.');
  const result = source.replace("const decodeComponent = require('decode-uri-component');",
    "const decoderModule = require('decode-uri-component');\nconst decodeComponent = typeof decoderModule === 'function' ? decoderModule : decoderModule.default;");
  if (hash(result) !== PATCHED) throw new Error('query-string patch verification failed.');
  return result;
};

const patchQueryString = (root = process.cwd()) => {
  const packageFile = require.resolve('query-string/package.json', { paths: [root] });
  const metadata = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
  if (metadata.version !== '7.1.3') throw new Error('Unexpected query-string version; review patch before updating.');
  const filename = path.join(path.dirname(packageFile), 'index.js');
  const source = fs.readFileSync(filename, 'utf8');
  const patched = patchSource(source);
  if (patched !== source) fs.writeFileSync(filename, patched);
};

if (require.main === module) patchQueryString();
module.exports = { patchSource, patchQueryString, PATCHED, hash };
