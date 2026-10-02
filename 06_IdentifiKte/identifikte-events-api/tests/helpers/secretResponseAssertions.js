const SECRET_PROPERTY_NAMES = new Set([
  'accesstoken',
  'mpaccesstoken',
  'refreshtoken',
  'mprefreshtoken',
  'clientsecret',
  'privatekey',
  'apikey',
  'password',
  'pass',
  'secret',
  'secretkey',
  'webhooksecret',
  'servertoken',
  'smtppassword',
  'mercadopagotoken',
  'qrsecret',
  'token',
]);

const ALLOWED_SECRET_METADATA_NAMES = new Set(['accesstokenconfigured']);

const normalizePropertyName = (name) => String(name)
  .replace(/[^a-z0-9]/gi, '')
  .toLowerCase();

const findSecretPropertyPaths = (value, currentPath = '$', findings = []) => {
  if (Array.isArray(value)) {
    value.forEach((child, index) => findSecretPropertyPaths(child, `${currentPath}[${index}]`, findings));
    return findings;
  }
  if (!value || typeof value !== 'object') return findings;

  Object.entries(value).forEach(([key, child]) => {
    const normalizedKey = normalizePropertyName(key);
    if (SECRET_PROPERTY_NAMES.has(normalizedKey)
        && !ALLOWED_SECRET_METADATA_NAMES.has(normalizedKey)) {
      const valueType = child === null ? 'null' : Array.isArray(child) ? 'array' : typeof child;
      findings.push({ path: `${currentPath}.${key}`, key, valueType });
    }
    findSecretPropertyPaths(child, `${currentPath}.${key}`, findings);
  });

  return findings;
};

const containsCanary = (value, canary) => JSON.stringify(value).includes(canary);

module.exports = { findSecretPropertyPaths, containsCanary };
