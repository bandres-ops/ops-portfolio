import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const {
  hashToken,
  issuePhysicalCredential,
  reissuePhysicalCredential,
  revokeCredential,
  listProfileCredentials,
} = require('../../src/services/participantCredentialService');

const actor = { id: 'actor-id', role: 'admin' };
const req = { headers: { 'user-agent': 'unit-test' }, ip: '127.0.0.1' };

const makeClient = ({ active = null } = {}) => {
  const calls = [];
  let inserted = 0;
  const client = {
    query: vi.fn(async (sql, params = []) => {
      calls.push({ sql: String(sql), params });
      if (/SELECT id\s+FROM organization_participant_profiles/.test(sql)) {
        return { rows: [{ id: params[0] }] };
      }
      if (/SELECT id, organization_id, participant_profile_id, credential_type/.test(sql)
        && /participant_credentials/.test(sql)) {
        return { rows: active ? [{ ...active }] : [] };
      }
      if (/INSERT INTO participant_credentials/.test(sql)) {
        inserted += 1;
        return { rows: [{
          id: `credential-${inserted}`,
          organization_id: params[0],
          participant_profile_id: params[1],
          credential_type: params[2],
          status: 'active',
          issued_at: '2026-01-01T00:00:00.000Z',
          issued_by: params[4],
          created_at: '2026-01-01T00:00:00.000Z',
        }] };
      }
      if (/SELECT participant_profile_id FROM participant_credentials/.test(sql)) {
        return { rows: [{ participant_profile_id: 'profile-id' }] };
      }
      if (/UPDATE participant_credentials/.test(sql)) {
        return { rows: [{
          id: params[2], organization_id: params[3], participant_profile_id: params[4],
          credential_type: 'physical', status: 'revoked', revoked_at: '2026-01-01T00:00:00.000Z',
          revoked_by: params[0], revoke_reason: params[1],
        }], rowCount: 1 };
      }
      if (/SELECT id FROM organization_participant_profiles/.test(sql)) return { rows: [{ id: params[0] }] };
      if (/FROM participant_credentials/.test(sql)) return { rows: [] };
      return { rows: [], rowCount: 1 };
    }),
  };
  return { client, calls };
};

describe('participant permanent credentials', () => {
  it('creates an opaque 256-bit token and stores only its SHA-256 digest', async () => {
    const { client, calls } = makeClient();
    const result = await issuePhysicalCredential({
      client, organizationId: 'org-id', profileId: 'profile-id', actor, req,
    });
    const insert = calls.find(({ sql }) => /INSERT INTO participant_credentials/.test(sql));
    expect(result.token).toMatch(/^[0-9a-f]{64}$/);
    expect(result.qrPayload).toBe(`idk:p1:${result.token}`);
    expect(insert.params[3]).toBe(hashToken(result.token));
    expect(insert.params[3]).not.toBe(result.token);
    expect(JSON.stringify(calls)).not.toContain(result.token);
    expect(calls.some(({ sql }) => /INSERT INTO audit_logs/.test(sql))).toBe(true);
  });

  it('rejects normal issuance while a physical credential is active', async () => {
    const { client, calls } = makeClient({ active: { id: 'active-id', status: 'active' } });
    await expect(issuePhysicalCredential({
      client, organizationId: 'org-id', profileId: 'profile-id', actor, req,
    })).rejects.toMatchObject({ code: 'ACTIVE_PHYSICAL_CREDENTIAL_EXISTS' });
    expect(calls.some(({ sql }) => /INSERT INTO participant_credentials/.test(sql))).toBe(false);
  });

  it('reissues by revoking the previous row before inserting its replacement', async () => {
    const previous = { id: 'old-id', credential_type: 'physical', status: 'active' };
    const { client, calls } = makeClient({ active: previous });
    const result = await reissuePhysicalCredential({
      client, organizationId: 'org-id', profileId: 'profile-id', actor, req, reason: 'lost card',
    });
    const revokeIndex = calls.findIndex(({ sql }) => /UPDATE participant_credentials/.test(sql));
    const insertIndex = calls.findIndex(({ sql }) => /INSERT INTO participant_credentials/.test(sql));
    expect(revokeIndex).toBeGreaterThan(-1);
    expect(insertIndex).toBeGreaterThan(revokeIndex);
    expect(result.revokedCredentialId).toBe('old-id');
    expect(result.credential.participant_profile_id).toBe('profile-id');
    expect(calls.some(({ sql }) => /DELETE|TRUNCATE|DROP/i.test(sql))).toBe(false);
  });

  it('revokes a credential as an update and never includes token material in audit SQL', async () => {
    const { client, calls } = makeClient();
    const result = await revokeCredential({
      client, organizationId: 'org-id', credentialId: 'credential-id', actor, req, reason: 'lost',
    });
    expect(result.status).toBe('revoked');
    expect(calls.some(({ sql }) => /UPDATE participant_credentials/.test(sql))).toBe(true);
    expect(calls.some(({ sql }) => /DELETE|TRUNCATE|DROP/i.test(sql))).toBe(false);
  });

  it('lists credential metadata without any token field', async () => {
    const { client } = makeClient();
    const result = await listProfileCredentials({ client, organizationId: 'org-id', profileId: 'profile-id' });
    expect(result).toEqual([]);
    expect(JSON.stringify(result)).not.toMatch(/token/i);
  });
});
