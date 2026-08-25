// Historical migrations were deployed with three-digit prefixes. Keep these
// identifiers immutable: renaming them changes the migration identity and can
// make an existing production history look like a different migration.
const LEGACY_MIGRATION_COMPATIBILITY = Object.freeze({
  '038_financial_redesign': Object.freeze({ sequence: 38, modernCounterpart: '0038_magic_links' }),
  '039_simplify_plans': Object.freeze({ sequence: 39, modernCounterpart: '0039_wallet_balance_check' }),
  '040_registration_modes': Object.freeze({ sequence: 40, modernCounterpart: '0040_enforce_capacity_trigger' }),
});

const LEGACY_MIGRATION_NAMES = Object.freeze(new Set(Object.keys(LEGACY_MIGRATION_COMPATIBILITY)));

const isMigrationDirectory = (name) => (
  /^\d{4}[a-z]?_[a-z0-9_]+$/i.test(name) || LEGACY_MIGRATION_NAMES.has(name)
);

const migrationSortKey = (name) => {
  const match = name.match(/^(\d+)([a-z]?)_/i);
  return {
    number: Number.parseInt(match?.[1] || '0', 10),
    suffix: (match?.[2] || '').toLowerCase(),
    name,
  };
};

const sortMigrations = (left, right) => {
  const a = migrationSortKey(left);
  const b = migrationSortKey(right);
  return a.number - b.number || a.suffix.localeCompare(b.suffix) || a.name.localeCompare(b.name);
};

const migrationSequence = (name) => {
  const legacy = LEGACY_MIGRATION_COMPATIBILITY[name];
  if (legacy) return legacy.sequence;
  const match = name.match(/^(\d+)[a-z]?_/i);
  return Number.parseInt(match?.[1] || '0', 10);
};

const isAllowedLegacyCollision = (names) => {
  if (names.length === 1 && LEGACY_MIGRATION_NAMES.has(names[0])) return true;
  if (names.length !== 2) return false;
  const legacyName = names.find((name) => LEGACY_MIGRATION_NAMES.has(name));
  const modernName = names.find((name) => name !== legacyName);
  return Boolean(legacyName && modernName
    && LEGACY_MIGRATION_COMPATIBILITY[legacyName].modernCounterpart === modernName);
};

const buildMigrationCatalog = (names) => {
  const discovered = [...names].sort(sortMigrations);
  const bySequence = new Map();

  for (const name of discovered) {
    const sequence = migrationSequence(name);
    const versions = bySequence.get(sequence) || [];
    versions.push(name);
    bySequence.set(sequence, versions);
  }

  for (const [sequence, versions] of bySequence) {
    const hasLegacy = versions.some((name) => LEGACY_MIGRATION_NAMES.has(name));
    if (hasLegacy && !isAllowedLegacyCollision(versions)) {
      throw new Error(
        `Ambiguous migration sequence ${sequence}: ${versions.join(', ')}. `
          + 'Only the documented 038/039/040 compatibility pairs may share a sequence.'
      );
    }
  }

  return discovered;
};

module.exports = {
  LEGACY_MIGRATION_COMPATIBILITY,
  LEGACY_MIGRATION_NAMES,
  isMigrationDirectory,
  migrationSequence,
  buildMigrationCatalog,
  sortMigrations,
};
