const os = require('os');

const DEFAULT_BUCKETS_SECONDS = [
  0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10,
];

const state = {
  requests: new Map(),
  requestLatency: new Map(),
  httpErrors: new Map(),
  applicationErrors: new Map(),
  processErrors: new Map(),
  healthChecks: new Map(),
  startedAtMs: Date.now(),
  lastCpuUsage: process.cpuUsage(),
  lastCpuSampleAtNs: process.hrtime.bigint(),
};

const escapeLabelValue = (value) =>
  String(value ?? 'unknown')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/"/g, '\\"');

const formatLabels = (labels = {}) => {
  const entries = Object.entries(labels).filter(([, value]) => value !== undefined && value !== null);

  if (entries.length === 0) {
    return '';
  }

  return `{${entries
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}="${escapeLabelValue(value)}"`)
    .join(',')}}`;
};

const createKey = (labels = {}) =>
  Object.entries(labels)
    .filter(([, value]) => value !== undefined && value !== null)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}:${String(value)}`)
    .join('|');

const getRouteLabel = (req = {}) => {
  if (req.observabilityRouteLabel) {
    return req.observabilityRouteLabel;
  }

  const routePath = req.route?.path;
  if (routePath) {
    const baseUrl = req.baseUrl && req.baseUrl !== '/' ? req.baseUrl : '';
    return `${baseUrl}${routePath}` || 'unknown';
  }

  const originalPath = typeof req.originalUrl === 'string' ? req.originalUrl.split('?')[0] : '';
  return originalPath || 'unknown';
};

const getStatusClass = (statusCode = 0) => {
  if (!Number.isFinite(statusCode) || statusCode < 100) {
    return 'unknown';
  }

  return `${Math.floor(statusCode / 100)}xx`;
};

const getMethodLabel = (req = {}) => req.method || 'UNKNOWN';

const getLatencyBuckets = (durationSeconds) => {
  let bucketIndex = DEFAULT_BUCKETS_SECONDS.length;

  for (let index = 0; index < DEFAULT_BUCKETS_SECONDS.length; index += 1) {
    if (durationSeconds <= DEFAULT_BUCKETS_SECONDS[index]) {
      bucketIndex = index;
      break;
    }
  }

  return bucketIndex;
};

const incrementMap = (map, labels, amount = 1) => {
  const key = createKey(labels);
  const current = map.get(key);

  if (current) {
    current.value += amount;
    return current;
  }

  const next = { labels: { ...labels }, value: amount };
  map.set(key, next);
  return next;
};

const observeRequest = ({ req, statusCode, durationMs, errorCode = null }) => {
  const labels = {
    method: getMethodLabel(req),
    route: getRouteLabel(req),
    status_class: getStatusClass(statusCode),
  };

  incrementMap(state.requests, labels, 1);

  const durationSeconds = Math.max(durationMs, 0) / 1000;
  const latencyKey = createKey({ method: labels.method, route: labels.route });
  const current = state.requestLatency.get(latencyKey);
  const nextBucketIndex = getLatencyBuckets(durationSeconds);
  const errorLabels = statusCode >= 400
    ? {
        method: labels.method,
        route: labels.route,
        status_class: labels.status_class,
        code: errorCode || String(statusCode),
      }
    : null;

  if (current) {
    current.count += 1;
    current.sum += durationSeconds;
    for (let index = nextBucketIndex; index < current.buckets.length; index += 1) {
      current.buckets[index] += 1;
    }
  } else {
    const buckets = new Array(DEFAULT_BUCKETS_SECONDS.length).fill(0);
    for (let index = nextBucketIndex; index < buckets.length; index += 1) {
      buckets[index] += 1;
    }

    state.requestLatency.set(latencyKey, {
      labels: {
        method: labels.method,
        route: labels.route,
      },
      count: 1,
      sum: durationSeconds,
      buckets,
    });
  }

  if (errorLabels) {
    incrementMap(state.httpErrors, errorLabels);
  }
};

const recordError = ({ req, statusCode = 500, code = 'INTERNAL_ERROR', type = 'app_error' } = {}) => {
  const labels = {
    method: getMethodLabel(req),
    route: getRouteLabel(req),
    status_class: getStatusClass(statusCode),
    code,
    type,
  };

  incrementMap(state.applicationErrors, labels, 1);
};

const recordUnhandledError = (type) => {
  incrementMap(state.processErrors, {
    method: 'process',
    route: 'process',
    status_class: '5xx',
    code: type,
    type: 'process',
  });
};

const setHealthCheck = (check, isHealthy) => {
  const key = createKey({ check });
  state.healthChecks.set(key, {
    labels: { check },
    value: isHealthy ? 1 : 0,
  });
};

const snapshotRuntime = () => {
  const memory = process.memoryUsage();
  const now = process.hrtime.bigint();
  const cpuDelta = process.cpuUsage(state.lastCpuUsage);
  const elapsedMicros = Math.max(Number(now - state.lastCpuSampleAtNs) / 1000, 1);

  state.lastCpuUsage = process.cpuUsage();
  state.lastCpuSampleAtNs = now;

  const cpuUsageRatio = (cpuDelta.user + cpuDelta.system) / elapsedMicros;

  return {
    uptimeSeconds: (Date.now() - state.startedAtMs) / 1000,
    loadAverage: os.loadavg()[0],
    cpuUsageRatio,
    memory,
  };
};

const renderCounterMetric = (name, help, rows, options = {}) => {
  const lines = [`# HELP ${name} ${help}`, `# TYPE ${name} ${options.type || 'counter'}`];

  for (const row of rows) {
    lines.push(`${name}${formatLabels(row.labels)} ${row.value}`);
  }

  return lines;
};

const renderHistogramMetric = (name, help, rows) => {
  const lines = [`# HELP ${name} ${help}`, `# TYPE ${name} histogram`];

  for (const row of rows) {
    const cumulative = row.buckets;
    for (let index = 0; index < DEFAULT_BUCKETS_SECONDS.length; index += 1) {
      lines.push(
        `${name}_bucket${formatLabels({ ...row.labels, le: String(DEFAULT_BUCKETS_SECONDS[index]) })} ${cumulative[index]}`
      );
    }
    lines.push(`${name}_bucket${formatLabels({ ...row.labels, le: '+Inf' })} ${row.count}`);
    lines.push(`${name}_sum${formatLabels(row.labels)} ${row.sum}`);
    lines.push(`${name}_count${formatLabels(row.labels)} ${row.count}`);
  }

  return lines;
};

const renderRuntimeMetrics = () => {
  const { uptimeSeconds, loadAverage, cpuUsageRatio, memory } = snapshotRuntime();
  const healthRows = Array.from(state.healthChecks.values());

  return [
    '# HELP identifikte_health_check_status Health check status (1 = healthy, 0 = unhealthy)',
    '# TYPE identifikte_health_check_status gauge',
    ...healthRows.map((row) => `identifikte_health_check_status${formatLabels(row.labels)} ${row.value}`),
    '# HELP identifikte_service_uptime_seconds Service uptime in seconds',
    '# TYPE identifikte_service_uptime_seconds gauge',
    `identifikte_service_uptime_seconds ${uptimeSeconds}`,
    '# HELP identifikte_system_load_average_1m System load average over 1 minute',
    '# TYPE identifikte_system_load_average_1m gauge',
    `identifikte_system_load_average_1m ${loadAverage}`,
    '# HELP identifikte_process_cpu_usage_ratio CPU usage ratio sampled between scrapes',
    '# TYPE identifikte_process_cpu_usage_ratio gauge',
    `identifikte_process_cpu_usage_ratio ${cpuUsageRatio}`,
    '# HELP identifikte_process_resident_memory_bytes Resident set size in bytes',
    '# TYPE identifikte_process_resident_memory_bytes gauge',
    `identifikte_process_resident_memory_bytes ${memory.rss}`,
    '# HELP identifikte_process_heap_used_bytes Heap used in bytes',
    '# TYPE identifikte_process_heap_used_bytes gauge',
    `identifikte_process_heap_used_bytes ${memory.heapUsed}`,
    '# HELP identifikte_process_heap_total_bytes Heap total in bytes',
    '# TYPE identifikte_process_heap_total_bytes gauge',
    `identifikte_process_heap_total_bytes ${memory.heapTotal}`,
    '# HELP identifikte_process_external_bytes External memory used in bytes',
    '# TYPE identifikte_process_external_bytes gauge',
    `identifikte_process_external_bytes ${memory.external}`,
  ];
};

const renderMetrics = () => {
  const requestRows = Array.from(state.requests.values());
  const latencyRows = Array.from(state.requestLatency.values());
  const httpErrorRows = Array.from(state.httpErrors.values());
  const applicationErrorRows = Array.from(state.applicationErrors.values());
  const processErrorRows = Array.from(state.processErrors.values());

  return [
    ...renderCounterMetric(
      'identifikte_http_requests_total',
      'Total HTTP requests handled by the API',
      requestRows
    ),
    ...renderHistogramMetric(
      'identifikte_http_request_duration_seconds',
      'HTTP request duration in seconds',
      latencyRows
    ),
    ...renderCounterMetric(
      'identifikte_http_errors_total',
      'Total HTTP error responses observed by the API',
      httpErrorRows
    ),
    ...renderCounterMetric(
      'identifikte_application_errors_total',
      'Total application errors observed by the API',
      applicationErrorRows
    ),
    ...renderCounterMetric(
      'identifikte_process_errors_total',
      'Total fatal process errors observed by the API',
      processErrorRows
    ),
    ...renderRuntimeMetrics(),
    '',
  ].join('\n');
};

const getMetricsJSON = () => {
  const requestRows = Array.from(state.requests.values());
  const latencyRows = Array.from(state.requestLatency.values());
  const { uptimeSeconds, memory, cpuUsageRatio } = snapshotRuntime();

  // Top Endpoints
  const endpoints = requestRows.map(r => ({
    route: r.labels.route,
    method: r.labels.method,
    statusClass: r.labels.status_class,
    count: r.value
  }));

  const groupedEndpoints = {};
  endpoints.forEach(e => {
    const key = `${e.method} ${e.route}`;
    if (!groupedEndpoints[key]) {
      groupedEndpoints[key] = { route: e.route, method: e.method, totalRequests: 0, errors: 0 };
    }
    groupedEndpoints[key].totalRequests += e.count;
    if (e.statusClass === '4xx' || e.statusClass === '5xx') {
      groupedEndpoints[key].errors += e.count;
    }
  });

  const topEndpoints = Object.values(groupedEndpoints)
    .sort((a, b) => b.totalRequests - a.totalRequests)
    .slice(0, 10);

  // Response Times
  const latencies = latencyRows.map(r => ({
    route: r.labels.route,
    method: r.labels.method,
    avgMs: r.count > 0 ? (r.sum / r.count) * 1000 : 0
  })).sort((a, b) => b.avgMs - a.avgMs).slice(0, 10);

  return {
    uptimeSeconds,
    memoryMb: Math.round(memory.rss / 1024 / 1024),
    cpuUsageRatio: Number(cpuUsageRatio.toFixed(2)),
    topEndpoints,
    slowestEndpoints: latencies,
    totalRequests: requestRows.reduce((acc, r) => acc + r.value, 0),
    totalErrors: requestRows.filter(r => r.labels.status_class === '4xx' || r.labels.status_class === '5xx').reduce((acc, r) => acc + r.value, 0),
  };
};

module.exports = {
  observeRequest,
  recordError,
  recordUnhandledError,
  setHealthCheck,
  renderMetrics,
  getRouteLabel,
  getStatusClass,
  snapshotRuntime,
  getMetricsJSON,
};
