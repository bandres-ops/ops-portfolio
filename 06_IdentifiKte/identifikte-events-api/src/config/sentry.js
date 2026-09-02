const Sentry = require('@sentry/node');
const { nodeProfilingIntegration } = require('@sentry/profiling-node');

const SENSITIVE_KEY = /(password|passwd|secret|token|authorization|cookie|api[-_]?key|access[-_]?key|private[-_]?key|signature|signed|presigned|email|phone|dni|document|medical|coordinates?|latitude|longitude)/i;

const sanitizeUrl = (value) => {
  if (typeof value !== 'string') return value;
  try {
    const parsed = new URL(value);
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (SENSITIVE_KEY.test(key) || key.toLowerCase().startsWith('x-amz-') || key.toLowerCase().startsWith('x-goog-')) {
        return `${parsed.origin}${parsed.pathname}?query=[REDACTED]`;
      }
    }
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return '[REDACTED_URL]';
  }
};

const sanitizeObject = (value, depth = 0) => {
  if (depth > 6 || value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map((item) => sanitizeObject(item, depth + 1));
  if (typeof value !== 'object') return value;

  const result = {};
  for (const [key, child] of Object.entries(value)) {
    if (SENSITIVE_KEY.test(key)) {
      result[key] = '[REDACTED]';
    } else {
      result[key] = sanitizeObject(child, depth + 1);
    }
  }
  return result;
};

const sanitizeEvent = (event) => {
  if (!event || typeof event !== 'object') return event;
  if (event.request) {
    event.request = { ...event.request };
    if (event.request.url) event.request.url = sanitizeUrl(event.request.url);
    delete event.request.data;
    if (event.request.headers) event.request.headers = sanitizeObject(event.request.headers);
    if (event.request.cookies) event.request.cookies = '[REDACTED]';
  }
  if (event.user) {
    event.user = { role: event.user.role || 'authenticated' };
  }
  if (event.extra) event.extra = sanitizeObject(event.extra);
  if (event.contexts) event.contexts = sanitizeObject(event.contexts);
  if (event.breadcrumbs) event.breadcrumbs = sanitizeObject(event.breadcrumbs);
  return event;
};

const initSentry = () => {
  if (process.env.SENTRY_DSN) {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      integrations: [
        Sentry.httpIntegration({ tracing: true }),
        Sentry.expressIntegration(),
        nodeProfilingIntegration(),
      ],
      tracesSampleRate: process.env.SENTRY_TRACES_SAMPLE_RATE ? parseFloat(process.env.SENTRY_TRACES_SAMPLE_RATE) : 0.1,
      profilesSampleRate: process.env.SENTRY_PROFILES_SAMPLE_RATE ? parseFloat(process.env.SENTRY_PROFILES_SAMPLE_RATE) : 0,
      environment: process.env.APP_ENV || process.env.NODE_ENV || 'development',
      release: process.env.APP_RELEASE || process.env.RENDER_GIT_COMMIT || process.env.GITHUB_SHA || undefined,
      sendDefaultPii: false,
      beforeSend: sanitizeEvent,
      beforeSendTransaction: sanitizeEvent,
    });
    return true;
  }
  return false;
};

module.exports = { initSentry, Sentry, sanitizeEvent, sanitizeUrl };
