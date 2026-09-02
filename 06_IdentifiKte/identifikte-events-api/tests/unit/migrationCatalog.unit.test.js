import { describe, expect, it } from 'vitest';
import {
  buildMigrationCatalog,
  canonicalMigrationVersion,
  MIGRATION_COMPATIBILITY_ALIASES,
  isMigrationDirectory,
  migrationId,
  sortMigrations,
  validateMigrationStructure,
} from '../../scripts/migrationCatalog.js';

describe('migration catalog', () => {
  it('maps the historical 0091 name to the canonical 0091a migration', () => {
    expect(MIGRATION_COMPATIBILITY_ALIASES['0091_organization_scoped_automations_v1'])
      .toBe('0091a_organization_scoped_automations_v1');
    expect(canonicalMigrationVersion('0091_organization_scoped_automations_v1'))
      .toBe('0091a_organization_scoped_automations_v1');
    expect(canonicalMigrationVersion('0091a_organization_scoped_automations_v1'))
      .toBe('0091a_organization_scoped_automations_v1');
  });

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

  it('treats numeric suffixes as explicit unique migration IDs', () => {
    expect(migrationId('0026_subscription_intervals')).toBe('0026');
    expect(migrationId('0026b_system_settings')).toBe('0026b');
    expect(() => buildMigrationCatalog([
      '0091_operational_analytics_snapshots_v1',
      '0091_organization_scoped_automations_v1',
    ])).toThrow(/Duplicate migration ID 0091/);
    expect(buildMigrationCatalog([
      '0091_operational_analytics_snapshots_v1',
      '0091a_organization_scoped_automations_v1',
    ])).toEqual([
      '0091_operational_analytics_snapshots_v1',
      '0091a_organization_scoped_automations_v1',
    ]);
  });

  it('rejects missing up.sql and accidental missing down.sql', () => {
    expect(() => validateMigrationStructure([
      { name: '0110_new_feature', hasUp: false, hasDown: true },
    ])).toThrow(/missing up.sql/);
    expect(() => validateMigrationStructure([
      { name: '0110_new_feature', hasUp: true, hasDown: false },
    ])).toThrow(/missing down.sql/);
  });

  it('allows only explicitly documented irreversible migrations', () => {
    expect(validateMigrationStructure([
      {
        name: '0110_retained_history',
        hasUp: true,
        hasDown: false,
        metadata: { reversible: false, reason: 'Retained history cannot be safely removed.' },
      },
    ])).toBe(true);
    expect(() => validateMigrationStructure([
      { name: '0110_retained_history', hasUp: true, hasDown: false, metadata: { reversible: false } },
    ])).toThrow(/metadata.reason/);
  });

  it('rejects a new three-digit migration instead of silently omitting it', () => {
    expect(isMigrationDirectory('041_new_feature')).toBe(false);
  });
});
