import { describe, expect, it } from 'vitest';
import {
  buildMigrationCatalog,
  isMigrationDirectory,
  sortMigrations,
} from '../../scripts/migrationCatalog.js';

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

  it('builds a deterministic catalog around the legacy compatibility window', () => {
    expect(buildMigrationCatalog([
      '0041_export_jobs',
      '040_registration_modes',
      '039_simplify_plans',
      '038_financial_redesign',
      '0037_cashless_wallets',
    ])).toEqual([
      '0037_cashless_wallets',
      '038_financial_redesign',
      '039_simplify_plans',
      '040_registration_modes',
      '0041_export_jobs',
    ]);
  });

  it('allows only the documented modern/legacy pairs to share a sequence', () => {
    expect(() => buildMigrationCatalog([
      '0040_enforce_capacity_trigger',
      '040_registration_modes',
    ])).not.toThrow();

    expect(() => buildMigrationCatalog([
      '0040_new_feature',
      '040_registration_modes',
    ])).toThrow(/Ambiguous migration sequence 40/);
  });

  it('rejects a new three-digit migration instead of silently omitting it', () => {
    expect(isMigrationDirectory('041_new_feature')).toBe(false);
  });
});
