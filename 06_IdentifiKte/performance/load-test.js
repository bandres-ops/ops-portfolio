import http from 'k6/http';
import ws from 'k6/ws';
import { check, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

const BASE_URL = __ENV.API_URL || 'http://127.0.0.1:5000';
const SCENARIO = __ENV.SCENARIO || 'public-page';
const PROFILE = __ENV.PROFILE || 'smoke';
const EVENT_SLUG = __ENV.EVENT_SLUG || 'load-test-event';
const EVENT_ID = __ENV.EVENT_ID || '';
const TOKEN = __ENV.ACCESS_TOKEN || '';

const scenarioErrors = new Rate('load_scenario_errors');
const scenarioRequests = new Counter('load_scenario_requests');
const scenarioLatency = new Trend('load_scenario_latency', true);

const profiles = {
  probe: [{ duration: '5s', target: 1 }, { duration: '2s', target: 0 }],
  smoke: [{ duration: '30s', target: 1 }, { duration: '30s', target: 0 }],
  small: [{ duration: '30s', target: 5 }, { duration: '2m', target: 5 }, { duration: '30s', target: 0 }],
  medium: [{ duration: '1m', target: 25 }, { duration: '5m', target: 25 }, { duration: '1m', target: 0 }],
  large: [{ duration: '1m', target: 100 }, { duration: '10m', target: 100 }, { duration: '1m', target: 0 }],
};

const blockedExternalTarget = /(neon\.tech|render\.com|upstash|resend\.com|mercadopago\.(com|com\.ar))/i;
if (__ENV.ALLOW_EXTERNAL !== 'true' && blockedExternalTarget.test(BASE_URL)) {
  throw new Error('Load tests refuse external/production-looking targets. Use a local or isolated test URL.');
}

export const options = {
  scenarios: {
    load: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: profiles[PROFILE] || profiles.smoke,
      gracefulRampDown: '10s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.02'],
    load_scenario_errors: ['rate<0.02'],
    load_scenario_latency: ['p(95)<1500', 'p(99)<3000'],
  },
  tags: { scenario: SCENARIO, profile: PROFILE },
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

function headers() {
  const result = { Accept: 'application/json', 'Content-Type': 'application/json' };
  if (TOKEN) result.Authorization = `Bearer ${TOKEN}`;
  return result;
}

function record(res, name, expected = (status) => status >= 200 && status < 400) {
  scenarioRequests.add(1, { operation: name });
  scenarioLatency.add(res.timings.duration, { operation: name });
  const ok = check(res, { [`${name}: expected response`]: (r) => expected(r.status) });
  scenarioErrors.add(!ok, { operation: name });
  return ok;
}

function randomSuffix() {
  return `${__VU}-${__ITER}-${Date.now()}`;
}

function publicPage() {
  record(http.get(`${BASE_URL}/api/public/events/${EVENT_SLUG}`), 'public_event');
}

function registration() {
  const payload = JSON.stringify({
    full_name: `Load ${randomSuffix()}`,
    email: `load-${randomSuffix()}@example.test`,
    phone: '+5491100000000',
    ticket_type: __ENV.TICKET_TYPE || 'General',
  });
  record(
    http.post(`${BASE_URL}/api/public/events/${EVENT_SLUG}/registrations`, payload, { headers: headers() }),
    'registration',
    (status) => [201, 409, 429].includes(status)
  );
}

function checkoutCreation() {
  // The existing manual-payment branch is the provider boundary stub: it exercises
  // IdentifiKTe's checkout/database path without contacting Mercado Pago.
  registration();
}

function scanner() {
  if (!TOKEN || !EVENT_ID || !__ENV.VALID_QR) {
    scenarioErrors.add(true, { operation: 'scanner', reason: 'missing_fixture' });
    return;
  }
  const payload = JSON.stringify({ qrData: __ENV.VALID_QR, location: { lat: -34.6, lng: -58.3 } });
  record(
    http.post(`${BASE_URL}/api/events/${EVENT_ID}/scanner/scan`, payload, { headers: headers() }),
    'scanner',
    (status) => [200, 400, 409, 403, 429].includes(status)
  );
}

function dashboard() {
  if (!TOKEN) {
    scenarioErrors.add(true, { operation: 'dashboard', reason: 'missing_token' });
    return;
  }
  record(http.get(`${BASE_URL}/api/organization/metrics/dashboard`, { headers: headers() }), 'dashboard');
}

function gps() {
  if (!TOKEN || !EVENT_ID) {
    scenarioErrors.add(true, { operation: 'gps', reason: 'missing_fixture' });
    return;
  }
  const payload = JSON.stringify({ latitude: -34.6037, longitude: -58.3816, accuracy: 8, timestamp: new Date().toISOString() });
  record(
    http.post(`${BASE_URL}/api/events/${EVENT_ID}/location`, payload, { headers: headers() }),
    'gps',
    (status) => [201, 403, 429].includes(status)
  );
}

function websocket() {
  if (!TOKEN || !EVENT_ID) {
    scenarioErrors.add(true, { operation: 'websocket', reason: 'missing_fixture' });
    return;
  }
  const wsUrl = `${BASE_URL.replace(/^http/, 'ws')}/socket.io/?EIO=4&transport=websocket&eventId=${encodeURIComponent(EVENT_ID)}`;
  const started = Date.now();
  const result = ws.connect(wsUrl, { headers: { Authorization: `Bearer ${TOKEN}` } }, (socket) => {
    socket.on('open', () => {
      socket.send('40');
      socket.send(`42["staff:update-location",${JSON.stringify({ latitude: -34.6037, longitude: -58.3816, accuracy: 8, timestamp: new Date().toISOString(), eventId: EVENT_ID })}]`);
      socket.setTimeout(() => socket.close(), Number(__ENV.WS_HOLD_MS || 1000));
    });
  });
  const ok = check(result, { 'websocket handshake completed': (r) => r && r.status === 101 });
  scenarioRequests.add(1, { operation: 'websocket' });
  scenarioLatency.add(Date.now() - started, { operation: 'websocket' });
  scenarioErrors.add(!ok, { operation: 'websocket' });
}

export default function () {
  switch (SCENARIO) {
    case 'public-page': publicPage(); break;
    case 'registration': registration(); break;
    case 'checkout': checkoutCreation(); break;
    case 'scanner': scanner(); break;
    case 'dashboard': dashboard(); break;
    case 'gps': gps(); break;
    case 'websocket': websocket(); break;
    default: throw new Error(`Unknown SCENARIO: ${SCENARIO}`);
  }
  sleep(Number(__ENV.THINK_TIME_SECONDS || 0.2));
}
