import { afterEach, describe, expect, it } from 'vitest';

const service = require('../../src/services/apiKeyService');
const { requireApiScope } = require('../../src/middleware/apiKeyAuth');

describe('organization API key core', () => {
  const previousSecret = process.env.API_KEY_HASH_SECRET;

  afterEach(() => {
    if (previousSecret === undefined) delete process.env.API_KEY_HASH_SECRET;
    else process.env.API_KEY_HASH_SECRET = previousSecret;
  });

  it('generates a versioned high-entropy key and hashes it with the server secret', () => {
    process.env.API_KEY_HASH_SECRET = 'unit-test-secret';
    const first = service.buildApiKey();
    const second = service.buildApiKey();
    expect(first.value).toMatch(/^idk_live_[A-Za-z0-9_-]+_[A-Za-z0-9_-]+$/);
    expect(first.value).not.toBe(second.value);
    expect(service.hashApiKey(first.value)).toHaveLength(64);
    expect(service.hashApiKey(first.value)).not.toBe(service.hashApiKey(second.value));
  });

  it('parses only the canonical credential format and compares digests safely', () => {
    const generated = service.buildApiKey();
    expect(service.parseApiKey(generated.value)).toMatchObject({ version: 'v1', prefix: generated.prefix });
    expect(service.parseApiKey('Bearer ' + generated.value)).toBeNull();
    expect(service.parseApiKey('idk_v2_bad_bad')).toBeNull();
    process.env.API_KEY_HASH_SECRET = 'unit-test-secret';
    expect(service.hashesMatch(service.hashApiKey(generated.value), service.hashApiKey(generated.value))).toBe(true);
    expect(service.hashesMatch(service.hashApiKey(generated.value), service.hashApiKey(`${generated.value}x`))).toBe(false);
  });

  it('normalizes valid scopes and rejects arbitrary or write scopes', () => {
    expect(service.normalizeScopes(['events:read', 'events:read', 'incidents:read'])).toEqual(['events:read', 'incidents:read']);
    expect(() => service.normalizeScopes(['payments:write'])).toThrowError(/permisos no soportados/);
    expect(() => service.normalizeScopes([])).toThrowError(/al menos un permiso/);
  });

  it('returns the secret only from create and omits hash fields from safe DTOs', async () => {
    process.env.API_KEY_HASH_SECRET = 'unit-test-secret';
    const inserted = [];
    const client = {
      query: async (text, params) => {
        if (text.includes('SELECT id FROM organizations')) return { rows: [{ id: 'org-1' }] };
        if (text.includes('COUNT(*)')) return { rows: [{ count: 0 }] };
        if (text.includes('INSERT INTO organization_api_keys')) {
          inserted.push({ text, params });
          return { rows: [{ id: 'key-1', name: 'BI', prefix: params[2], scopes: params[5], created_by: 'user-1', created_at: new Date(), expires_at: null, last_used_at: null, revoked_at: null, revoked_by: null }] };
        }
        throw new Error(`Unexpected query: ${text}`);
      },
    };
    const created = await service.create({ organizationId: 'org-1', createdBy: 'user-1', input: { name: ' BI ', scopes: ['events:read'] }, client });
    expect(created.apiKey).toMatch(/^idk_live_/);
    expect(created).not.toHaveProperty('keyHash');
    expect(created).not.toHaveProperty('secret');
    expect(inserted[0].params).not.toContain(created.apiKey);
  });

  it('enforces exact database scopes and denies by default', () => {
    const outcome = (required, scopes) => {
      let error;
      requireApiScope(required)({ auth: { type: 'API_KEY', scopes } }, {}, (nextError) => { error = nextError; });
      return error;
    };
    expect(outcome('events:read', ['events:read'])).toBeUndefined();
    expect(outcome('events:read', ['event:read'])?.code).toBe('insufficient_scope');
    expect(outcome('admin:*', ['admin:*'])?.code).toBe('insufficient_scope');
  });

  it('allows metadata reduction but rejects scope expansion', async () => {
    const row = { id: 'key-1', name: 'BI', scopes: ['events:read', 'reports:read'], created_by: 'user-1', created_at: new Date(), expires_at: null, last_used_at: null, revoked_at: null, revoked_by: null, prefix: 'idk_live_prefix' };
    const client = { query: async (text) => {
      if (text.includes('SELECT id, organization_id')) return { rows: [row] };
      if (text.includes('UPDATE organization_api_keys')) return { rows: [{ ...row, name: 'BI nuevo', scopes: ['events:read'] }] };
      throw new Error(`Unexpected query: ${text}`);
    } };
    const result = await service.update({ organizationId: 'org-1', id: 'key-1', input: { name: 'BI nuevo', scopes: ['events:read'] }, client });
    expect(result.after.scopes).toEqual(['events:read']);
    await expect(service.update({ organizationId: 'org-1', id: 'key-1', input: { scopes: ['events:read', 'checkins:read'] }, client })).rejects.toMatchObject({ code: 'API_KEY_SCOPE_EXPANSION_REQUIRES_ROTATION' });
  });

  it('revocation is idempotent and safe DTO never exposes secret material', async () => {
    const row = { id: 'key-1', name: 'BI', scopes: ['events:read'], prefix: 'idk_live_prefix', created_at: new Date(), expires_at: null, last_used_at: null, revoked_at: new Date(), revoked_by: 'user-1', key_hash: 'secret-hash' };
    const client = { query: async () => ({ rows: [row] }) };
    const revoked = await service.revoke({ organizationId: 'org-1', id: 'key-1', revokedBy: 'user-1', client });
    expect(revoked.status).toBe('REVOKED');
    expect(revoked).not.toHaveProperty('keyHash');
    expect(revoked).not.toHaveProperty('key_hash');
  });
});
