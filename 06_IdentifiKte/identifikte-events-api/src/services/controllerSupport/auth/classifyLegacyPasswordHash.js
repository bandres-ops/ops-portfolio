const classifyLegacyPasswordHash = (stored) => {
  if (typeof stored !== 'string' || !stored) return 'missing';
  if (/^[a-f0-9]{32}$/i.test(stored)) return 'md5';
  if (/^[a-f0-9]{64}$/i.test(stored)) return 'sha256';
  if (/^[^:]+:[a-f0-9]{64}$/i.test(stored)) return 'hmac-sha256';
  if (stored.startsWith('$2')) return 'invalid-bcrypt';
  return 'plaintext-or-unknown';
};
module.exports = { classifyLegacyPasswordHash };
