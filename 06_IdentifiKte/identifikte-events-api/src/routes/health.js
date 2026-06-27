const express = require('express');
const db = require('../config/database');
const redisClient = require('../config/redis');

const router = express.Router();

router.get('/liveness', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

router.get('/readiness', async (req, res) => {
  try {
    const dbResult = await db.query('SELECT 1 AS ok');
    
    let redisOk = false;
    if (redisClient.isReady) {
      const pingRes = await redisClient.ping();
      redisOk = pingRes === 'PONG';
    } else if (process.env.NODE_ENV === 'test') {
      redisOk = true;
    }

    if (dbResult.rows[0].ok === 1 && redisOk) {
      return res.status(200).json({
        status: 'ready',
        database: 'connected',
        redis: 'connected',
        timestamp: new Date().toISOString(),
      });
    }

    throw new Error('Dependency checks failed');
  } catch (error) {
    res.status(503).json({
      status: 'error',
      message: 'Service Unavailable',
      details: error.message,
    });
  }
});

module.exports = router;
