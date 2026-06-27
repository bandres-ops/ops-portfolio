const { createClient } = require('redis');

const redisClient = createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379',
});

redisClient.on('error', (err) => console.error('Redis Client Error', err));

// Only connect if not in test env
if (process.env.NODE_ENV !== 'test') {
  redisClient.connect().catch(console.error);
}

module.exports = redisClient;
