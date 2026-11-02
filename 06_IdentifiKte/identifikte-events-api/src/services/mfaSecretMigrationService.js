const { needsMigration, reencrypt } = require('./mfaCryptoService');

const migrateMfaSecrets = async (client, { apply = false } = {}) => {
  const result = await client.query('SELECT id, mfa_secret FROM users WHERE mfa_secret IS NOT NULL FOR UPDATE');
  const stats = { candidates: result.rows.length, migrated: 0, alreadyCurrent: 0 };
  for (const row of result.rows) {
    if (!needsMigration(row.mfa_secret)) { stats.alreadyCurrent += 1; continue; }
    const encrypted = reencrypt(row.mfa_secret);
    if (apply) await client.query('UPDATE users SET mfa_secret = $1 WHERE id = $2', [encrypted, row.id]);
    stats.migrated += 1;
  }
  return stats;
};

module.exports = { migrateMfaSecrets };
