const SUPERSEDED_MARKER = '(superseded:';

const getMigrationExecutionState = (record) => {
  if (!record || typeof record.name !== 'string' || record.name.trim() === '') {
    return 'UNKNOWN';
  }

  if (record.name.includes(SUPERSEDED_MARKER)) {
    return 'SUPERSEDED';
  }

  return 'APPLIED';
};

const isSupersededRecord = (record) => getMigrationExecutionState(record) === 'SUPERSEDED';

const isRollbackEligible = (record) => getMigrationExecutionState(record) === 'APPLIED';

const buildRollbackPlan = (records, targetCount = '1', canonicalCatalog = []) => {
  const states = records.map((record) => ({
    record,
    state: getMigrationExecutionState(record),
  }));

  const unknown = states.find(({ state }) => state === 'UNKNOWN');
  if (unknown) {
    throw new Error(
      `Migration history has an unknown execution state for ${unknown.record.version}; `
        + 'rollback stopped safely without executing down.sql.'
    );
  }

  const canonicalOrder = new Map(canonicalCatalog.map((version, index) => [version, index]));
  const missingFromCatalog = states.find(({ record, state }) => (
    state === 'APPLIED' && !canonicalOrder.has(record.version)
  ));
  if (missingFromCatalog) {
    throw new Error(
      `Applied migration ${missingFromCatalog.record.version} is missing from the canonical catalog; `
        + 'rollback stopped safely without executing down.sql.'
    );
  }

  const rollbackEligible = states
    .filter(({ state }) => state === 'APPLIED')
    .map(({ record }) => record)
    .sort((left, right) => canonicalOrder.get(left.version) - canonicalOrder.get(right.version))
    .reverse();
  const superseded = states
    .filter(({ state }) => state === 'SUPERSEDED')
    .map(({ record }) => record);

  const count = targetCount === 'all'
    ? rollbackEligible.length
    : Math.max(0, Number.parseInt(targetCount || '1', 10));

  return {
    rollbackEligible,
    superseded,
    selected: rollbackEligible.slice(0, count),
  };
};

module.exports = {
  SUPERSEDED_MARKER,
  getMigrationExecutionState,
  isSupersededRecord,
  isRollbackEligible,
  buildRollbackPlan,
};
