import { afterEach, describe, expect, it } from 'vitest';

const service = require('../../src/services/apiKeyService');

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
});
