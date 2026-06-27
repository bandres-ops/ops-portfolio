const { createClient } = require('redis');

const USE_REDIS = process.env.USE_REDIS !== 'false';

const redisClient = createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379',
});

redisClient.on('error', (err) => console.error('Redis Client Error', err.message));

// Only connect if not in test env and USE_REDIS is true
if (process.env.NODE_ENV !== 'test' && USE_REDIS) {
  redisClient.connect().catch(console.error);
}

module.exports = { redisClient, USE_REDIS };
