import { describe, it, expect, vi } from 'vitest';
import db from '../../src/config/database';
import {
  runWithTenantContext,
  runWithGlobalContext,
} from '../../src/middleware/tenantContext';

describe('tenant context isolation', () => {
  it('rejects an unapproved global/bypass context', () => {
    expect(() => runWithTenantContext({ scope: 'global', isSuperadmin: true }, () => {}))
      .toThrowError(/explicit authorization/i);
    expect(() => runWithTenantContext({ bypassRLS: true }, () => {}))
      .toThrowError(/explicit authorization/i);
  });

  it('requires an audit reason and an authorized actor for global access', () => {
    expect(() => runWithGlobalContext({ actor: { type: 'worker' } }, () => {}))
      .toThrowError(/audit reason/i);
    expect(() => runWithGlobalContext({ actor: { type: 'unknown' }, reason: 'test' }, () => {}))
      .toThrowError(/authorized actor/i);
  });

  it('applies tenant context without enabling the superadmin bypass', async () => {
    const queries = [];
    const client = { query: vi.fn(async (text, params) => { queries.push({ text, params }); }) };

    await db.applyContext(client, { scope: 'tenant', organizationId: 'org-a' });

    expect(queries).toEqual([
      expect.objectContaining({ params: ['org-a'] }),
      expect.objectContaining({ params: ['0'] }),
      expect.objectContaining({ params: [''] }),
      expect.objectContaining({ params: [''] }),
      expect.objectContaining({ params: [''] }),
    ]);
  });

  it('enables global RLS visibility only for the explicit global context', async () => {
    const queries = [];
    const client = { query: vi.fn(async (text, params) => { queries.push({ text, params }); }) };

    await runWithGlobalContext(
      { actor: { role: 'superadmin', id: 'admin-a' }, reason: 'tenant-isolation-test' },
      () => db.applyContext(client, { ...({ scope: 'global', isSuperadmin: true, globalAuthorization: true }) })
    );

    expect(queries[0].params).toEqual(['']);
    expect(queries[1].params).toEqual(['1']);
  });
});
