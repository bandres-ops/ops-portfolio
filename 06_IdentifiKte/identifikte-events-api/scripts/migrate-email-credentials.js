require('dotenv').config();

const db = require('../src/config/database');
const {
  CREDENTIAL_STORAGE_STATUS,
  classifyCredentialStorage,
  encryptCredentials,
  readLegacyCredentialsForMigration,
} = require('../src/services/emailCredentialStorage');

const summarize = (rows) => rows.reduce((result, row) => {
  const status = classifyCredentialStorage(row.email_settings?.credentials);
  result[status] = (result[status] || 0) + 1;
  return result;
}, {});

const listCredentialRows = async (client) => {
  const organizations = await client.query(
    `SELECT id, email_settings FROM organizations WHERE email_settings IS NOT NULL`
  );
  const system = await client.query(
    `SELECT key AS id, value AS email_settings FROM system_settings WHERE key = 'global_email'`
  );

  return [
    ...organizations.rows.map((row) => ({ ...row, source: 'organization' })),
    ...system.rows.map((row) => ({ ...row, source: 'system_settings' })),
  ];
};

const migrateRow = async ({ source, id, emailSettings, client }) => {
  const currentStatus = classifyCredentialStorage(emailSettings?.credentials);
  if (currentStatus !== CREDENTIAL_STORAGE_STATUS.LEGACY_PLAINTEXT) {
    return { migrated: false, status: currentStatus };
  }

  const legacyCredentials = readLegacyCredentialsForMigration(emailSettings.credentials);
  const encryptedCredentials = encryptCredentials(legacyCredentials);
  if (classifyCredentialStorage(encryptedCredentials) !== CREDENTIAL_STORAGE_STATUS.ENCRYPTED) {
    throw new Error(`Encrypted credential verification failed for ${source}:${id}`);
  }

  const table = source === 'organization' ? 'organizations' : 'system_settings';
  const idColumn = source === 'organization' ? 'id' : 'key';
  const settingsColumn = source === 'organization' ? 'email_settings' : 'value';
  await client.query(
    `UPDATE ${table}
     SET ${settingsColumn} = jsonb_set(COALESCE(${settingsColumn}, '{}'::jsonb), '{credentials}', $1::jsonb, true)
     WHERE ${idColumn} = $2`,
    [JSON.stringify(encryptedCredentials), id]
  );

  return { migrated: true, status: CREDENTIAL_STORAGE_STATUS.ENCRYPTED };
};

const run = async ({ apply = false, client = db.rawPool } = {}) => {
  const rows = await listCredentialRows(client);
  const before = summarize(rows);
  const result = {
    mode: apply ? 'apply' : 'dry-run',
    rows: rows.length,
    before,
    migrated: 0,
    manual_review_required: (before[CREDENTIAL_STORAGE_STATUS.INVALID] || 0),
  };

  if (!apply) return result;

  for (const row of rows) {
    if (classifyCredentialStorage(row.email_settings?.credentials)
      !== CREDENTIAL_STORAGE_STATUS.LEGACY_PLAINTEXT) continue;

    const txClient = await db.rawPool.connect();
    try {
      await txClient.query('BEGIN');
      const table = row.source === 'organization' ? 'organizations' : 'system_settings';
      const idColumn = row.source === 'organization' ? 'id' : 'key';
      const settingsColumn = row.source === 'organization' ? 'email_settings' : 'value';
      const current = await txClient.query(
        `SELECT ${settingsColumn} AS email_settings FROM ${table} WHERE ${idColumn} = $1 FOR UPDATE`,
        [row.id]
      );
      const latestSettings = current.rows[0]?.email_settings;
      const migrated = await migrateRow({
        source: row.source,
        id: row.id,
        emailSettings: latestSettings,
        client: txClient,
      });
      await txClient.query('COMMIT');
      if (migrated.migrated) result.migrated += 1;
    } catch (error) {
      await txClient.query('ROLLBACK');
      throw error;
    } finally {
      txClient.release();
    }
  }

  return result;
};

const main = async () => {
  const apply = process.argv.includes('--apply');
  const dryRun = process.argv.includes('--dry-run');
  if (apply === dryRun) {
    throw new Error('Use exactly one mode: --dry-run or --apply');
  }

  const result = await run({ apply });
  console.log(JSON.stringify(result, null, 2));
};

if (require.main === module) {
  main()
    .catch((error) => {
      console.error(`Email credential migration failed: ${error.message}`);
      process.exitCode = 1;
    })
    .finally(async () => {
      await db.rawPool.end();
    });
}

module.exports = { summarize, listCredentialRows, migrateRow, run };
