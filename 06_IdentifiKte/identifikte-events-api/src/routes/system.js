const express = require('express');
const { buildHealthPayload, buildLivePayload } = require('../observability/health');
const { renderMetrics } = require('../observability/metrics');
const packageJson = require('../../package.json');

const router = express.Router();

// Determines if the request IP comes from a trusted internal source.
// In production, Prometheus scrapes from within the Docker bridge network (172.16-31.x.x, 10.x.x.x).
// Loopback is always trusted (direct server access or same-container proxy).
const PRIVATE_IP_RE = /^(127\.|::1$|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/;

const isPrivateIp = (ip = '') => {
  const clean = ip.replace(/^::ffff:/, ''); // Normalize IPv4-mapped IPv6
  return PRIVATE_IP_RE.test(clean);
};

const requireMetricsAccess = (req, res, next) => {
  const nodeEnv = process.env.NODE_ENV || 'development';

  // Always allow in development and test — no friction for local work.
  if (nodeEnv === 'development' || nodeEnv === 'test') {
    return next();
  }

  const clientIp = req.ip || req.socket?.remoteAddress || '';

  // Allow requests from private/loopback network (Prometheus in Docker, localhost proxy).
  if (isPrivateIp(clientIp)) {
    return next();
  }

  // Optional: allow a pre-configured bearer token for controlled remote access.
  const metricsToken = process.env.METRICS_BEARER_TOKEN;
  if (metricsToken) {
    const authHeader = req.headers.authorization || '';
    const [scheme, token] = authHeader.split(' ');
    if (scheme === 'Bearer' && token === metricsToken) {
      return next();
    }
  }

  // All other requests are denied. Return 404 instead of 403 to avoid
  // confirming the endpoint exists to external scanners.
  return res.status(404).send('Not Found');
};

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

router.get('/version', (_req, res) => {
  res.json({
    service: 'identifikte-events-api',
    version: packageJson.version,
    commit: process.env.APP_RELEASE || process.env.RENDER_GIT_COMMIT || process.env.GITHUB_SHA || 'unknown',
    environment: process.env.APP_ENV || process.env.NODE_ENV || 'unknown',
  });
});

router.get('/metrics', requireMetricsAccess, (_req, res) => {
  res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
  res.send(renderMetrics());
});

module.exports = router;
