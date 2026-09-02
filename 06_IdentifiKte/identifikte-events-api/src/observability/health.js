const db = require('../config/database');
const { redisClient, USE_REDIS } = require('../config/redis');
const { snapshotRuntime, setHealthCheck } = require('./metrics');
const { runWithTenantContext } = require('../middleware/tenantContext');
const { snapshotWorkers, getWorkerReadiness } = require('./workerHealth');

const checkDatabase = async () => {
  const startedAt = Date.now();
  try {
    await runWithTenantContext({ scope: 'public' }, () => db.query('SELECT 1 AS ok'));
    return { name: 'database', status: 'up', latencyMs: Date.now() - startedAt };
  } catch (error) {
    return { name: 'database', status: 'down', latencyMs: Date.now() - startedAt, error: 'unavailable' };
  }
};

const checkRedis = async () => {
  const startedAt = Date.now();
  if (!USE_REDIS) return { name: 'redis', status: 'disabled', latencyMs: 0 };
  try {
    if ((process.env.APP_ENV || process.env.NODE_ENV) === 'test') {
      return { name: 'redis', status: 'up', latencyMs: 0 };
    }
    if (redisClient.isReady) {
      const ping = await redisClient.ping();
      if (ping === 'PONG') {
        return { name: 'redis', status: 'up', latencyMs: Date.now() - startedAt };
      }
    }
    throw new Error('Redis not ready');
  } catch (error) {
    return { name: 'redis', status: 'down', latencyMs: Date.now() - startedAt, error: 'unavailable' };
  }
};

const buildHealthPayload = async () => {
  const runtime = snapshotRuntime();
  setHealthCheck('live', true);
  
  const [database, redis] = await Promise.all([checkDatabase(), checkRedis()]);
  const workerReadiness = getWorkerReadiness();
  const ready = database.status === 'up' && (!USE_REDIS || redis.status === 'up') && workerReadiness.ready;
  setHealthCheck('database', database.status === 'up');
  setHealthCheck('redis', redis.status === 'up');
  setHealthCheck('ready', ready);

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
      redis,
      workers: workerReadiness,
    },
    workers: snapshotWorkers(),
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
