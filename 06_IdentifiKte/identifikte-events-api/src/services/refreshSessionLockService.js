const SESSION_TABLES = Object.freeze({
  admin: Object.freeze({ table: 'auth_refresh_sessions', userColumn: 'user_id' }),
  attendee: Object.freeze({ table: 'attendee_refresh_sessions', userColumn: 'attendee_id' }),
});

const lockKey = (scope, kind, value) => `identifikte:refresh:${scope}:${kind}:${value}`;

const lockRefreshFamily = async (client, scope, familyId) => {
  if (!SESSION_TABLES[scope] || !familyId) return;
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [lockKey(scope, 'family', familyId)]);
};

const lockLegacyRefreshToken = async (client, scope, tokenHash) => {
  if (!SESSION_TABLES[scope] || !tokenHash) return;
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [lockKey(scope, 'legacy-token', tokenHash)]);
};

const lockRefreshFamiliesForUser = async (client, scope, userId) => {
  const definition = SESSION_TABLES[scope];
  if (!definition || !userId) return;

  const families = await client.query(
    `SELECT DISTINCT family_id FROM ${definition.table}
     WHERE ${definition.userColumn} = $1
     ORDER BY family_id`,
    [userId]
  );

  // Multiple family locks are always taken in UUID order to avoid lock cycles.
  for (const { family_id: familyId } of families.rows) {
    await lockRefreshFamily(client, scope, familyId);
  }
};

module.exports = {
  lockRefreshFamily,
  lockLegacyRefreshToken,
  lockRefreshFamiliesForUser,
};
