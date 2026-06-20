const db = require('../config/database');
const { snapshotRuntime, setHealthCheck } = require('./metrics');

const checkDatabase = async () => {
  const startedAt = Date.now();

  try {
    await db.query('SELECT 1 AS ok');
    setHealthCheck('ready', true);

    return {
      name: 'database',
      status: 'up',
      latencyMs: Date.now() - startedAt,
    };
  } catch (error) {
    setHealthCheck('ready', false);
    return {
      name: 'database',
      status: 'down',
      latencyMs: Date.now() - startedAt,
      error: error.message,
    };
  }
};

const buildHealthPayload = async () => {
  const runtime = snapshotRuntime();
  setHealthCheck('live', true);
  const database = await checkDatabase();
  const ready = database.status === 'up';

  return {
    status: ready ? 'ok' : 'degraded',
    service: 'identifikte-events-api',
    timestamp: new Date().toISOString(),
    runtime: {
      uptimeSeconds: runtime.uptimeSeconds,
      memoryRssBytes: runtime.memory.rss,
      cpuUsageRatio: runtime.cpuUsageRatio,
    },
    checks: {
      live: { status: 'up' },
      ready: ready ? { status: 'up' } : { status: 'down' },
      database,
    },
  };
};

const buildLivePayload = () => {
  const runtime = snapshotRuntime();
  setHealthCheck('live', true);

  return {
    status: 'ok',
    service: 'identifikte-events-api',
    timestamp: new Date().toISOString(),
    runtime: {
      uptimeSeconds: runtime.uptimeSeconds,
      memoryRssBytes: runtime.memory.rss,
      cpuUsageRatio: runtime.cpuUsageRatio,
    },
  };
};

module.exports = {
  buildHealthPayload,
  buildLivePayload,
};
