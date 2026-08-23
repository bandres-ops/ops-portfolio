require('./src/config/env');
const db = require('./src/config/database');

async function analyzePasswords() {
  const isBcryptHash = (stored) => typeof stored === 'string' && stored.startsWith('$2');
  const isLegacyHmac = (stored) => typeof stored === 'string' && stored.includes(':') && stored.split(':').length === 2;
  const isSha256 = (stored) => typeof stored === 'string' && stored.length === 64 && /^[a-f0-9]+$/i.test(stored);
  const isMd5 = (stored) => typeof stored === 'string' && stored.length === 32 && /^[a-f0-9]+$/i.test(stored);

  let counts = {
    bcrypt: 0,
    'legacy-hmac': 0,
    sha256: 0,
    md5: 0,
    'plaintext-or-unknown': 0,
    'null': 0
  };

  try {
    const result = await db.query('SELECT password_hash FROM users');
    for (const row of result.rows) {
      const hash = row.password_hash;
      if (!hash) {
        counts['null']++;
      } else if (isBcryptHash(hash)) {
        counts.bcrypt++;
      } else if (isLegacyHmac(hash)) {
        counts['legacy-hmac']++;
      } else if (isSha256(hash)) {
        counts.sha256++;
      } else if (isMd5(hash)) {
        counts.md5++;
      } else {
        counts['plaintext-or-unknown']++;
      }
    }

    console.log(JSON.stringify(counts, null, 2));
  } catch (error) {
    console.error('Error executing query:', error);
  } finally {
    process.exit(0);
  }
}

analyzePasswords();
