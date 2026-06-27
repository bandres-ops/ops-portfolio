const apicache = require('apicache');
const { redisClient, USE_REDIS } = require('../config/redis');
const { logger } = require('../config/logger');

// Initialize cache with Redis if available, fallback to memory
let cacheInstance;
if (USE_REDIS) {
  cacheInstance = apicache.options({
    redisClient: redisClient,
    debug: process.env.NODE_ENV !== 'production',
    defaultDuration: '1 minute',
    statusCodes: {
      include: [200, 201], // Only cache successful responses
    },
  }).middleware;
} else {
  cacheInstance = apicache.options({
    debug: process.env.NODE_ENV !== 'production',
    defaultDuration: '1 minute',
    statusCodes: {
      include: [200, 201],
    },
  }).middleware;
}

// 30 seconds cache for public event landing data to absorb traffic spikes
const cachePublicEvent = cacheInstance('30 seconds');

module.exports = {
  cachePublicEvent,
};
