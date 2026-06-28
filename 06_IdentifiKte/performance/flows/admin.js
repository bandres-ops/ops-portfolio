import http from 'k6/http';
import { check, sleep } from 'k6';
import { getScenarioOptions, BASE_URL } from '../config.js';
import { getHeaders, login } from '../utils.js';

export const options = getScenarioOptions();

const TEST_EMAIL = __ENV.TEST_EMAIL || 'admin@identifikte.com';
const TEST_PASSWORD = __ENV.TEST_PASSWORD || '123456';

export function setup() {
  const token = login(TEST_EMAIL, TEST_PASSWORD);
  return { token };
}

export default function (data) {
  const headers = getHeaders(data.token);

  // 1. Cargar el dashboard principal (stats)
  const resStats = http.get(`${BASE_URL}/api/superadmin/stats`, { headers });
  check(resStats, {
    'stats is 200': (r) => r.status === 200,
  });

  // 2. Listar eventos
  const resEvents = http.get(`${BASE_URL}/api/superadmin/events?limit=20`, { headers });
  check(resEvents, {
    'events is 200': (r) => r.status === 200,
  });
  
  // Simulamos tiempo de lectura del organizador
  sleep(2);
  
  // 3. Reportes globales
  const resFinance = http.get(`${BASE_URL}/api/superadmin/finance-dashboard`, { headers });
  check(resFinance, {
    'finance dashboard is 200 or 403': (r) => r.status === 200 || r.status === 403,
  });
  
  sleep(1);
}
