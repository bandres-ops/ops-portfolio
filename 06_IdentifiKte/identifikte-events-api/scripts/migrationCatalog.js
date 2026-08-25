const LEGACY_MIGRATION_NAMES = Object.freeze(new Set([
  '038_financial_redesign',
  '039_simplify_plans',
  '040_registration_modes',
]));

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

module.exports = {
  LEGACY_MIGRATION_NAMES,
  isMigrationDirectory,
  sortMigrations,
};
