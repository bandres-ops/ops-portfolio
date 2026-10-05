import { describe, expect, it } from 'vitest';

const crypto = require('node:crypto');
const { createPersistedMagicLink, MAGIC_LINK_TTL_MS } = require('../../src/services/magicLinkService');
const { sendMagicLinkEmail } = require('../../src/services/magicLinkEmail');
const { decrypt } = require('../../src/services/cryptoService');

describe('persisted magic-link creation', () => {
  it('persists only a SHA-256 hash and uses the configured 15-minute lifetime', async () => {
    let insert;
    const client = {
      query: async (sql, params) => {
        insert = { sql, params };
        return { rowCount: 1, rows: [] };
      },
    };

    const before = Date.now();
    const { token, tokenHash, expiresAt } = await createPersistedMagicLink({ client, attendeeId: 'attendee-id' });

    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(tokenHash).toBe(crypto.createHash('sha256').update(token).digest('hex'));
    expect(insert.sql).toContain('INSERT INTO magic_link_tokens');
    expect(insert.params).toEqual([tokenHash, 'attendee-id', expiresAt]);
    expect(insert.params).not.toContain(token);
    expect(expiresAt.getTime()).toBeGreaterThanOrEqual(before + MAGIC_LINK_TTL_MS);
    expect(expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + MAGIC_LINK_TTL_MS);
  });

  it('stores an encrypted outbox token that the worker can decrypt, never the bearer token itself', async () => {
    const token = crypto.randomBytes(32).toString('hex');
    let queued;
    const client = {
      query: async (_sql, params) => {
        queued = JSON.parse(params[2]);
        return { rowCount: 1, rows: [{ id: 'job-id' }] };
      },
    };

    await sendMagicLinkEmail({ email: 'attendee@example.test', full_name: 'Fixture Attendee' }, token, {
      client,
      correlationId: 'fixture-correlation',
    });

    expect(queued.attendee.email).toBe('attendee@example.test');
    expect(queued.encryptedToken).toBeTruthy();
    expect(decrypt(queued.encryptedToken)).toBe(token);
    expect(JSON.stringify(queued)).not.toContain(token);
    expect(JSON.stringify(queued)).not.toContain('/magic-login?token=');
  });
});
