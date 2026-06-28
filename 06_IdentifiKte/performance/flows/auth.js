import http from 'k6/http';
import { check, sleep } from 'k6';
import { getScenarioOptions, BASE_URL } from '../config.js';
import { getHeaders, login } from '../utils.js';

export const options = getScenarioOptions();

// Se asume que existe un admin creado (ej. superadmin o admin de prueba)
// En un entorno CI, estos se inyectan por ENV
const TEST_EMAIL = __ENV.TEST_EMAIL || 'admin@identifikte.com';
const TEST_PASSWORD = __ENV.TEST_PASSWORD || '123456';

export default function () {
  // 1. Login
  const token = login(TEST_EMAIL, TEST_PASSWORD);
  sleep(1);

  // 2. Refresh Token
  const refreshUrl = `${BASE_URL}/api/public/refresh-token`;
  const res = http.post(refreshUrl, null, { headers: getHeaders(token) });
  
  check(res, {
    'refresh is 200': (r) => r.status === 200,
    'refresh returns new token': (r) => r.json('data.accessToken') !== undefined,
  });
  
  sleep(1);
}
