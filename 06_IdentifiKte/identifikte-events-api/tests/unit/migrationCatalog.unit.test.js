import { describe, expect, it } from 'vitest';
import { isMigrationDirectory, sortMigrations } from '../../scripts/migrationCatalog.js';

describe('migration catalog', () => {
  it('recognizes only the explicitly supported historical three-digit migrations', () => {
    expect(isMigrationDirectory('038_financial_redesign')).toBe(true);
    expect(isMigrationDirectory('039_simplify_plans')).toBe(true);
    expect(isMigrationDirectory('040_registration_modes')).toBe(true);
    expect(isMigrationDirectory('037_unknown_migration')).toBe(false);
    expect(isMigrationDirectory('0041_export_jobs')).toBe(true);
  });

  it('sorts historical numeric versions before four-digit versions', () => {
    expect([
      '0041_export_jobs',
      '040_registration_modes',
      '039_simplify_plans',
      '038_financial_redesign',
      '0026b_system_settings',
      '0026_subscription_intervals',
    ].sort(sortMigrations)).toEqual([
      '0026_subscription_intervals',
      '0026b_system_settings',
      '038_financial_redesign',
      '039_simplify_plans',
      '040_registration_modes',
      '0041_export_jobs',
    ]);
  });
});
