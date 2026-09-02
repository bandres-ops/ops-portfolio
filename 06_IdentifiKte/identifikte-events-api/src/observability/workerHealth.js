const workers = new Map();
const WORKER_STALE_MS = Number(process.env.WORKER_STALE_MS || 2 * 60 * 1000);
const WORKER_STARTUP_GRACE_MS = Number(process.env.WORKER_STARTUP_GRACE_MS || 60 * 1000);

const declareWorker = (name, { critical = false } = {}) => {
  const current = workers.get(name) || { name, polls: 0, failures: 0, declaredAt: new Date().toISOString() };
  current.critical = critical;
  current.status = current.status || 'starting';
  workers.set(name, current);
};

const registerWorker = (name, { critical = false } = {}) => {
  const current = workers.get(name) || { name, critical, status: 'starting', polls: 0, failures: 0 };
  current.critical = critical;
  current.status = 'running';
  current.startedAt = current.startedAt || new Date().toISOString();
  current.lastHeartbeatAt = new Date().toISOString();
  workers.set(name, current);
};

const heartbeatWorker = (name) => {
  const current = workers.get(name);
  if (!current || current.status === 'stopped') return;
  current.lastHeartbeatAt = new Date().toISOString();
  current.polls += 1;
};

const recordWorkerFailure = (name, error) => {
  const current = workers.get(name);
  if (!current) return;
  current.failures += 1;
  current.lastFailureAt = new Date().toISOString();
  current.lastFailureCode = error?.code || 'WORKER_FAILURE';
  current.status = 'degraded';
};

const recordWorkerStopped = (name) => {
  const current = workers.get(name);
  if (!current) return;
  current.status = 'stopped';
  current.stoppedAt = new Date().toISOString();
};

const snapshotWorkers = () => Array.from(workers.values()).map(({ name, critical, status, polls, failures, startedAt, lastHeartbeatAt, lastFailureAt, lastFailureCode, stoppedAt }) => ({
  name, critical, status, polls, failures, startedAt, lastHeartbeatAt, lastFailureAt, lastFailureCode, stoppedAt,
}));

const getWorkerReadiness = (now = Date.now()) => {
  const staleBefore = now - WORKER_STALE_MS;
  const criticalWorkers = Array.from(workers.values()).filter((worker) => worker.critical);
  const failed = criticalWorkers.filter((worker) => (
    ['stopped', 'degraded'].includes(worker.status)
    || (worker.status === 'starting' && (!worker.declaredAt || new Date(worker.declaredAt).getTime() + WORKER_STARTUP_GRACE_MS < now))
    || (worker.status === 'running' && (!worker.lastHeartbeatAt || new Date(worker.lastHeartbeatAt).getTime() < staleBefore))
  ));
  return {
    ready: failed.length === 0,
    critical: criticalWorkers.map(({ name, status, lastHeartbeatAt }) => ({ name, status, lastHeartbeatAt })),
    failed: failed.map(({ name, status, lastHeartbeatAt }) => ({ name, status, lastHeartbeatAt })),
  };
};

const resetWorkers = () => workers.clear();

module.exports = { declareWorker, registerWorker, heartbeatWorker, recordWorkerFailure, recordWorkerStopped, snapshotWorkers, getWorkerReadiness, resetWorkers };
