import http from 'k6/http';
import { check, sleep } from 'k6';
import { getScenarioOptions, BASE_URL } from '../config.js';
import { getHeaders, login, randomInt } from '../utils.js';

export const options = getScenarioOptions();

const TEST_EMAIL = __ENV.TEST_EMAIL;
const TEST_PASSWORD = __ENV.TEST_PASSWORD;

if (!TEST_EMAIL || !TEST_PASSWORD) throw new Error('TEST_EMAIL and TEST_PASSWORD are required');

export default function () {
  // 1. Login
  const token = login(TEST_EMAIL, TEST_PASSWORD);

  if (!token) {
    // Throttling en caso de error para no saturar al backend
    sleep(randomInt(2, 5));
    return;
  }

  // Think time realista post-login
  sleep(randomInt(1, 3));

  // 2. Refresh Token
  const refreshUrl = `${BASE_URL}/api/auth/refresh`;
  const res = http.post(refreshUrl, null, { headers: getHeaders(token) });

  check(res, {
    'refresh is 200': (r) => r.status === 200,
    'refresh returns new token': (r) => r.json('data.accessToken') !== undefined,
  });

  // Think time antes de la próxima iteración
  sleep(randomInt(1, 3));
}
