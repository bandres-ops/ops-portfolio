// Historical migrations were deployed with three-digit prefixes. Keep these
// identifiers immutable: renaming them changes the migration identity and can
// make an existing production history look like a different migration.
const LEGACY_MIGRATION_COMPATIBILITY = Object.freeze({
  '038_financial_redesign': Object.freeze({ sequence: 38, modernCounterpart: '0038_magic_links' }),
  '039_simplify_plans': Object.freeze({ sequence: 39, modernCounterpart: '0039_wallet_balance_check' }),
  '040_registration_modes': Object.freeze({ sequence: 40, modernCounterpart: '0040_enforce_capacity_trigger' }),
});

const LEGACY_MIGRATION_NAMES = Object.freeze(new Set(Object.keys(LEGACY_MIGRATION_COMPATIBILITY)));
const MIGRATION_COMPATIBILITY_ALIASES = Object.freeze({
  '0091_organization_scoped_automations_v1': '0091a_organization_scoped_automations_v1',
});

const canonicalMigrationVersion = (version) => MIGRATION_COMPATIBILITY_ALIASES[version] || version;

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

const migrationId = (name) => {
  const match = name.match(/^(\d{4}[a-z]?)_/i);
  return match?.[1]?.toLowerCase() || null;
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
  const byId = new Map();

  for (const name of discovered) {
    const id = migrationId(name);
    if (!id) continue;
    const versions = byId.get(id) || [];
    versions.push(name);
    byId.set(id, versions);
  }

  for (const [id, versions] of byId) {
    if (versions.length > 1) {
      throw new Error(
        `Duplicate migration ID ${id}: ${versions.join(', ')}. `
          + 'Migration IDs must be unique; rename the newer migration before applying it.'
      );
    }
  }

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

const validateMigrationStructure = (entries) => {
  for (const entry of entries) {
    const { name, hasUp, hasDown, metadata = null } = entry;
    if (!isMigrationDirectory(name)) {
      throw new Error(`Invalid migration directory name: ${name}`);
    }
    if (!hasUp) {
      throw new Error(`Migration ${name} is missing up.sql`);
    }
    if (metadata !== null && (typeof metadata !== 'object' || Array.isArray(metadata))) {
      throw new Error(`Migration ${name} has invalid metadata.json`);
    }
    if (metadata && typeof metadata.reversible !== 'boolean') {
      throw new Error(`Migration ${name} metadata must declare reversible as a boolean`);
    }
    const reversible = metadata?.reversible !== false;
    if (reversible && !hasDown) {
      throw new Error(
        `Migration ${name} is missing down.sql. Declare {"reversible":false,"reason":"..."} if irreversible.`
      );
    }
    if (!reversible && (!metadata.reason || typeof metadata.reason !== 'string')) {
      throw new Error(`Irreversible migration ${name} must document metadata.reason`);
    }
  }
  return true;
};

module.exports = {
  LEGACY_MIGRATION_COMPATIBILITY,
  LEGACY_MIGRATION_NAMES,
  MIGRATION_COMPATIBILITY_ALIASES,
  canonicalMigrationVersion,
  isMigrationDirectory,
  migrationSequence,
  migrationId,
  buildMigrationCatalog,
  validateMigrationStructure,
  sortMigrations,
};
