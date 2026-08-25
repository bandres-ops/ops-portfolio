import { describe, expect, it } from 'vitest';
import { assertMigrationChecksum, checksum } from '../../scripts/migrationChecksum.js';

describe('migration rollback checksum validation', () => {
  it('accepts an unchanged applied migration', () => {
    const content = 'CREATE TABLE example (id uuid);';
    expect(() => assertMigrationChecksum({
      version: '0041_export_jobs',
      storedChecksum: checksum(content),
      filesystemContent: content,
    })).not.toThrow();
  });

  it.each(['0041_export_jobs', '038_financial_redesign'])
  ('fails before down.sql for checksum drift in %s', (version) => {
    expect(() => assertMigrationChecksum({
      version,
      storedChecksum: 'a'.repeat(64),
      filesystemContent: 'changed migration content',
    })).toThrow(/down\.sql was not executed/);
  });
});
