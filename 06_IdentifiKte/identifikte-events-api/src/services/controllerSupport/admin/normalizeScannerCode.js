const { SCANNER_QR_PREFIX } = require('./SCANNER_QR_PREFIX.js');
const normalizeScannerCode = (value) => {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';

  if (trimmed.toLowerCase().startsWith(SCANNER_QR_PREFIX)) {
    return trimmed.slice(SCANNER_QR_PREFIX.length).trim();
  }

  return trimmed;
};
module.exports = { normalizeScannerCode };
