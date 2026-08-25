import { describe, expect, it } from 'vitest';
import {
  buildRollbackPlan,
  getMigrationExecutionState,
  isRollbackEligible,
  isSupersededRecord,
} from '../../scripts/migrationState.js';

const record = (version, name = version) => ({
  version,
  name,
  checksum: `checksum-${version}`,
  applied_at: new Date().toISOString(),
});

describe('migration execution state', () => {
  it('distinguishes applied and superseded history records', () => {
    const applied = record('0041_feature', 'feature');
    const superseded = record('040_registration_modes', '040_registration_modes (superseded: already present)');

    expect(getMigrationExecutionState(applied)).toBe('APPLIED');
    expect(getMigrationExecutionState(superseded)).toBe('SUPERSEDED');
    expect(isRollbackEligible(applied)).toBe(true);
    expect(isRollbackEligible(superseded)).toBe(false);
    expect(isSupersededRecord(superseded)).toBe(true);
  });

  it('selects only applied migrations for down 1', () => {
    const plan = buildRollbackPlan([
      record('038_financial_redesign', '038_financial_redesign (superseded: legacy compatibility)'),
      record('039_simplify_plans', '039_simplify_plans (superseded: structures exist)'),
      record('040_registration_modes', '040_registration_modes (superseded: column exists)'),
      record('0041_export_jobs', 'export_jobs'),
    ], '1');

    expect(plan.selected.map(({ version }) => version)).toEqual(['0041_export_jobs']);
    expect(plan.superseded.map(({ version }) => version)).toEqual([
      '038_financial_redesign',
      '039_simplify_plans',
      '040_registration_modes',
    ]);
  });

  it('counts only applied migrations for down N and reset/all', () => {
    const records = [
      record('0037_cashless_wallets', 'cashless_wallets'),
      record('038_financial_redesign', '038_financial_redesign (superseded: legacy compatibility)'),
      record('039_simplify_plans', '039_simplify_plans (superseded: structures exist)'),
      record('040_registration_modes', '040_registration_modes (superseded: column exists)'),
      record('0041_export_jobs', 'export_jobs'),
      record('0042_reports', 'reports'),
    ];

    expect(buildRollbackPlan(records, '2').selected.map(({ version }) => version))
      .toEqual(['0042_reports', '0041_export_jobs']);
    expect(buildRollbackPlan(records, 'all').selected.map(({ version }) => version))
      .toEqual(['0042_reports', '0041_export_jobs', '0037_cashless_wallets']);
  });

  it('keeps superseded-only history intact and selects nothing', () => {
    const plan = buildRollbackPlan([
      record('038_financial_redesign', '038_financial_redesign (superseded: legacy compatibility)'),
      record('039_simplify_plans', '039_simplify_plans (superseded: structures exist)'),
      record('040_registration_modes', '040_registration_modes (superseded: column exists)'),
    ], 'all');

    expect(plan.selected).toEqual([]);
    expect(plan.superseded).toHaveLength(3);
  });

  it('fails safe for an unknown execution state without selecting SQL', () => {
    expect(() => buildRollbackPlan([
      record('0041_export_jobs', ''),
    ], '1')).toThrow(/unknown execution state/);
  });
});
