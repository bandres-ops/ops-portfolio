import { describe, expect, it } from 'vitest';
import { evaluateHistory, readCatalog, sanitizeTarget } from '../../scripts/upgrade-preflight.js';

describe('upgrade preflight target sanitization', () => {
  it('reports identity without credentials', () => {
    expect(sanitizeTarget('postgresql://alice:secret@localhost:5433/events')).toEqual({
      protocol: 'postgresql:', host: 'localhost', port: '5433', database: 'events', user: 'alice',
    });
  });
  it('includes the historical 0044 migration and its current checksum in the read-only catalog', async () => {
    const catalog = await readCatalog();
    expect(catalog.find(({ version }) => version === '0044_modify_magic_links_for_hashes')?.checksum).toMatch(/^[a-f0-9]{64}$/);
  });
  it('accepts a coherent history through 0044 and reports later migrations as pending', async () => {
    const catalog = await readCatalog();
    const rows = catalog.slice(0, catalog.findIndex(({ version }) => version === '0044_modify_magic_links_for_hashes') + 1)
      .map(({ version, checksum }) => ({ version, name: version, checksum, applied_at: new Date(0) }));
    const result = evaluateHistory({ databaseUrl: 'postgresql://test:secret@localhost:5433/events', rows, catalog });
    expect(result.status).toBe('PREFLIGHT_OK_READ_ONLY');
    expect(result.migration0044.applied).toBe(true);
    expect(result.pending).toContain('0045_internal_mfa');
  });
  it('fails closed for empty history, unknown versions and checksum divergence', async () => {
    const catalog = await readCatalog();
    const known = catalog.find(({ version }) => version === '0001_initial_schema');
    const target = 'postgresql://test:secret@localhost:5433/events';
    expect(() => evaluateHistory({ databaseUrl: target, rows: [], catalog })).toThrow(/está vacía/);
    expect(() => evaluateHistory({ databaseUrl: target, rows: [{ version: '9999_unknown', checksum: '0'.repeat(64) }], catalog })).toThrow(/versiones aplicadas desconocidas/);
    expect(() => evaluateHistory({ databaseUrl: target, rows: [{ version: known.version, checksum: '0'.repeat(64) }], catalog })).toThrow(/checksums divergentes/);
  });
  it('fails closed if the history skipped 0044 but applied 0045', async () => {
    const catalog = await readCatalog();
    const versions = new Set(['0043_onboarding_state', '0045_internal_mfa']);
    const rows = catalog.filter(({ version }) => versions.has(version))
      .map(({ version, checksum }) => ({ version, name: version, checksum }));
    expect(() => evaluateHistory({
      databaseUrl: 'postgresql://test:secret@localhost:5433/events', rows, catalog,
    })).toThrow(/historial no contiguo/);
  });
});
