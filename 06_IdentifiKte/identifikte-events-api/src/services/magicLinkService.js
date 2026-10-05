const crypto = require('crypto');

const MAGIC_LINK_TTL_MS = 15 * 60 * 1000;

const createPersistedMagicLink = async ({ client, attendeeId }) => {
  if (!client?.query) throw new Error('Database client is required to create a magic link');
  if (!attendeeId) throw new Error('Attendee is required to create a magic link');

  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date(Date.now() + MAGIC_LINK_TTL_MS);

  await client.query(
    `INSERT INTO magic_link_tokens (token_hash, attendee_id, expires_at)
     VALUES ($1, $2, $3)`,
    [tokenHash, attendeeId, expiresAt]
  );

  return { token, tokenHash, expiresAt };
};

const deletePersistedMagicLink = async ({ client, tokenHash }) => {
  if (!client?.query) throw new Error('Database client is required to remove a magic link');
  await client.query('DELETE FROM magic_link_tokens WHERE token_hash = $1', [tokenHash]);
};

module.exports = { createPersistedMagicLink, deletePersistedMagicLink, MAGIC_LINK_TTL_MS };
