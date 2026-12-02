const { createClient } = require('redis');

const USE_REDIS = !['false', '0', 'no'].includes(String(process.env.USE_REDIS ?? 'true').toLowerCase());
const runtimeEnvironment = process.env.APP_ENV || process.env.NODE_ENV;
const isProductionLike = ['production', 'staging'].includes(runtimeEnvironment);
const configuredRedisUrl = process.env.REDIS_URL?.trim();

const validateRedisUrl = (redisUrl, { required = false, tlsRequired = false } = {}) => {
  if (!redisUrl) {
    if (required) throw new Error('REDIS_URL is required when USE_REDIS is enabled in production/staging');
    return null;
  }
  let parsed;
  try {
    parsed = new URL(redisUrl);
  } catch {
    throw new Error('REDIS_URL must be a valid Redis TCP URL using redis:// or rediss://');
  }
  if (!['redis:', 'rediss:'].includes(parsed.protocol)) {
    throw new Error('REDIS_URL must use redis:// or rediss://; Upstash REST URLs are not supported by this TCP client');
  }
  if (tlsRequired && parsed.protocol !== 'rediss:') {
    throw new Error('REDIS_URL must use rediss:// in production/staging for the Upstash TLS endpoint');
  }
  if (!parsed.hostname) throw new Error('REDIS_URL must include a Redis hostname');
  return parsed;
};

const redisUrl = validateRedisUrl(configuredRedisUrl, {
  required: USE_REDIS && isProductionLike,
  tlsRequired: USE_REDIS && isProductionLike,
});
const resolvedRedisUrl = configuredRedisUrl || (isProductionLike ? null : 'redis://localhost:6379');

const redisClient = createClient({
  ...(resolvedRedisUrl ? { url: resolvedRedisUrl } : {}),
  socket: {
    connectTimeout: 15_000,
    keepAlive: true,
    keepAliveInitialDelay: 30_000,
    reconnectStrategy: (retries) => Math.min(250 * (2 ** Math.min(retries, 6)), 30_000),
  },
});

let redisConnectionPromise = null;
let lastRedisError = null;
let lastRedisErrorAt = 0;

redisClient.on('error', (err) => {
  const message = err instanceof Error ? err.message : String(err);
  const now = Date.now();
  if (message !== lastRedisError || now - lastRedisErrorAt >= 60_000) {
    lastRedisError = message;
    lastRedisErrorAt = now;
    console.error('Redis Client Error', message);
  }
});

const connectRedis = async () => {
  if (!USE_REDIS || redisClient.isReady) return redisClient;
  if (redisClient.isOpen && !redisConnectionPromise) {
    // The existing socket owns reconnects. Calling connect again would fail or
    // leave rate-limit requests waiting indefinitely for an unavailable Redis.
    throw new Error('Redis reconnecting');
  }
  if (!redisConnectionPromise) {
    // Let synchronous application imports finish before starting the socket's
    // timeout. Concurrent callers still share one connection attempt.
    redisConnectionPromise = new Promise((resolve) => setImmediate(resolve))
      .then(() => redisClient.connect()).finally(() => {
      redisConnectionPromise = null;
    });
  }
  return redisConnectionPromise;
};

if (process.env.NODE_ENV !== 'test' && USE_REDIS) {
  connectRedis().catch((err) => {
    console.error('Redis connection unavailable; retry strategy remains active', err.message);
  });
}

module.exports = { redisClient, USE_REDIS, connectRedis, validateRedisUrl, redisUrl };
