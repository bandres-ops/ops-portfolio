const { initSentry, Sentry } = require('./config/sentry');
const sentryEnabled = initSentry();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { corsOptions, MARKETING_ALLOWED_ORIGINS, TRUST_PROXY_HOPS } = require('./config/appConfig');
const { requestLogger } = require('./middleware/requestLogger');
const { observabilityMiddleware } = require('./middleware/observability');
const { errorHandler } = require('./middleware/errorHandler');
const { apiRateLimiter, adminApiRateLimiter } = require('./middleware/rateLimiters');
const { requireAuth } = require('./middleware/auth');
const { validateOrigin } = require('./middleware/csrf');
const helmet = require('helmet');
const compression = require('compression');

const authRoutes = require('./routes/auth');
const superadminRoutes = require('./routes/superadmin');
const adminRoutes = require('./routes/admin');
const publicRoutes = require('./routes/public');
const systemRoutes = require('./routes/system');
const ownerRoutes = require('./routes/owner');
const organizationRoutes = require('./routes/organization');
const billingRoutes = require('./routes/billing');
const uploadsRoutes = require('./routes/uploads');
const uploadAccessRoutes = require('./routes/uploadAccess');
const attendeeAuthRoutes = require('./routes/attendeeAuth');
const attendeeProfileRoutes = require('./routes/attendeeProfile');
const attendeePortalRoutes = require('./routes/attendeePortal');
const publicApiV1Routes = require('./routes/publicApiV1');
const { domainTenantResolver } = require('./middleware/domainTenantResolver');
const { tenantMiddleware } = require('./middleware/tenantContext');
const notificationsRoutes = require('./routes/notifications');
const pushDevicesRoutes = require('./routes/pushDevices');

const app = express();

const noopIo = {
  emit() {},
  to() {
    return { emit() {} };
  },
  in() {
    return { emit() {} };
  },
};

app.set('io', noopIo);

// SECURITY FIX: Configurable trust proxy for correct Rate Limiting IP detection
app.set('trust proxy', TRUST_PROXY_HOPS);
app.disable('x-powered-by');


app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "blob:", "https:"],
      connectSrc: ["'self'", "https:"],
      fontSrc: ["'self'", "https:", "data:"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
      upgradeInsecureRequests: [],
    },
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}));
app.use((req, res, next) => {
  // GPS is entitlement-gated by the feature service; do not disable it globally.
  res.setHeader('Permissions-Policy', 'geolocation=(self), microphone=(), camera=(), payment=()');
  next();
});
app.use(compression());

app.use(requestLogger);
app.use(observabilityMiddleware);
app.use((req, res, next) => {
  if (req.id && !res.headersSent) {
    res.setHeader('X-Request-Id', req.id);
  }
  if (req.correlationId && !res.headersSent) {
    res.setHeader('X-Correlation-Id', req.correlationId);
  }

  next();
});
const defaultCors = cors(corsOptions);
const marketingCors = cors({
  origin: MARKETING_ALLOWED_ORIGINS,
  methods: ['POST', 'OPTIONS'],
  credentials: false,
});
app.use((req, res, next) => (
  req.path === '/api/public/marketing/demo-requests'
    ? marketingCors(req, res, next)
    : defaultCors(req, res, next)
));
app.use(validateOrigin);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use('/uploads', uploadsRoutes);
app.use('/api/uploads', requireAuth, tenantMiddleware, uploadAccessRoutes);
app.use('/saas-panel', express.static(path.join(__dirname, '..', 'public', 'saas-panel')));
app.use(systemRoutes);

// Public integrations have their own per-key/per-organization limits and
// must not inherit the browser/admin /api bucket below.
app.use('/api/v1', publicApiV1Routes);

app.use('/api/auth', apiRateLimiter, authRoutes);
app.use('/api/attendee/auth', apiRateLimiter, attendeeAuthRoutes);
app.use('/api/attendee/profile', apiRateLimiter, attendeeProfileRoutes);
app.use('/api/attendee', apiRateLimiter, attendeePortalRoutes);
// Authentication must run before the public-traffic limiter on protected
// routes. Only a server-verified staff identity can bypass that IP bucket;
// the authenticated per-user limiter and endpoint-specific limits still run.
app.use('/api/superadmin', requireAuth, apiRateLimiter, tenantMiddleware, adminApiRateLimiter, superadminRoutes);
app.use('/api/events', requireAuth, apiRateLimiter, tenantMiddleware, adminApiRateLimiter, adminRoutes);
app.use('/api/public', apiRateLimiter, domainTenantResolver, publicRoutes);
app.use('/api/owner', requireAuth, apiRateLimiter, tenantMiddleware, adminApiRateLimiter, ownerRoutes);
// The router authenticates private billing routes after its signed provider webhook.
app.use('/api/organization/billing', apiRateLimiter, billingRoutes);
app.use('/api/organization', requireAuth, apiRateLimiter, tenantMiddleware, adminApiRateLimiter, organizationRoutes);
app.use('/api/notifications', requireAuth, apiRateLimiter, tenantMiddleware, adminApiRateLimiter, notificationsRoutes);
app.use('/api/push/devices', requireAuth, apiRateLimiter, tenantMiddleware, adminApiRateLimiter, pushDevicesRoutes);

if (sentryEnabled) {
  Sentry.setupExpressErrorHandler(app);
}

app.use(errorHandler);

module.exports = app;
