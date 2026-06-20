const express = require('express');
const { buildHealthPayload, buildLivePayload } = require('../observability/health');
const { renderMetrics } = require('../observability/metrics');

const router = express.Router();

router.get('/health', async (_req, res, next) => {
  try {
    const payload = await buildHealthPayload();
    const statusCode = payload.status === 'ok' ? 200 : 503;
    return res.status(statusCode).json(payload);
  } catch (error) {
    return next(error);
  }
});

router.get('/health/live', (_req, res) => {
  res.json(buildLivePayload());
});

router.get('/health/ready', async (_req, res, next) => {
  try {
    const payload = await buildHealthPayload();
    const statusCode = payload.checks.ready.status === 'up' ? 200 : 503;
    return res.status(statusCode).json(payload);
  } catch (error) {
    return next(error);
  }
});

router.get('/metrics', (_req, res) => {
  res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
  res.send(renderMetrics());
});

module.exports = router;
