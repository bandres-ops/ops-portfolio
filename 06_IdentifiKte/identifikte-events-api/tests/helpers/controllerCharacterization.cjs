const fs = require('node:fs');
const path = require('node:path');
function loadControllerWithFaults(role) {
  const root = process.env.PHASE5_CONTROLLER_SOURCE_ROOT || path.resolve(__dirname, '../../src'),
    trace = [],
    cache = new Map(),
    stubs = new Map();
  const fault = (name) =>
    new Proxy(function () {}, {
      get(_target, key) {
        if (key === Symbol.toPrimitive) return () => name;
        if (key === 'then') return undefined;
        return fault(name + '.' + String(key));
      },
      apply(_target, _self, args) {
        trace.push({ call: name, args });
        const error = new Error('Synthetic dependency failure');
        error.code = 'SYNTHETIC_FAILURE';
        throw error;
      },
    });
  const external = (name) => {
    if (stubs.has(name)) return stubs.get(name);
    let value;
    if (name === 'middleware/errorHandler') {
      value = {
        AppError: class AppError extends Error {
          constructor(message, statusCode, code) {
            super(message);
            this.statusCode = statusCode;
            this.code = code;
          }
        },
      };
    } else if (name === 'validation/requestSchemas')
      value = { registrationSortFields: ['full_name', 'created_at'] };
    else value = fault(name);
    stubs.set(name, value);
    return value;
  };
  const entry = path.join(root, 'controllers', role + 'Controller.js');
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const module = { exports: {} };
    cache.set(file, module);
    const source =
      file === entry && process.env.PHASE5_CONTROLLER_BASELINE_FILE
        ? fs.readFileSync(process.env.PHASE5_CONTROLLER_BASELINE_FILE, 'utf8')
        : fs.readFileSync(file, 'utf8');
    const localRequire = (ref) => {
      if (!ref.startsWith('.')) return external(ref);
      let resolved = path.resolve(path.dirname(file), ref);
      if (!path.extname(resolved)) resolved += '.js';
      let key = path.relative(root, resolved).replaceAll('\\', '/').replace(/\.js$/, '');
      if (
        key.startsWith('controllers/' + role + '/') ||
        key.startsWith('services/controllerSupport/' + role + '/') ||
        key.startsWith('services/' + role + '/') ||
        key.startsWith('repositories/' + role + '/')
      )
        return load(resolved);
      return external(key);
    };
    new Function('require', 'module', 'exports', source)(localRequire, module, module.exports);
    return module.exports;
  }
  return { controller: load(entry), trace };
}
const cleanControllerTrace = (value) => {
  if (typeof value === 'function') return '[function]';
  if (Array.isArray(value)) return value.map(cleanControllerTrace);
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cleanControllerTrace(item)]));
  return value;
};
module.exports = { loadControllerWithFaults, cleanControllerTrace };
