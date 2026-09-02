import http from 'k6/http';
import { check, sleep } from 'k6';
import { getScenarioOptions, BASE_URL } from '../config.js';
import { getHeaders, login, randomInt } from '../utils.js';

export const options = getScenarioOptions();

const TEST_EMAIL = __ENV.TEST_EMAIL;
const TEST_PASSWORD = __ENV.TEST_PASSWORD;

if (!TEST_EMAIL || !TEST_PASSWORD) throw new Error('TEST_EMAIL and TEST_PASSWORD are required');

// DATA ISOLATION POR VU:
// El token vive en memoria del Virtual User actual y se reutiliza
// durante todas las iteraciones de este VU.
let vuToken = null;

export default function () {
  // ==========================================
  // AUTH FLOW (Solo se ejecuta 1 vez por VU)
  // ==========================================
  if (!vuToken) {
    vuToken = login(TEST_EMAIL, TEST_PASSWORD);
    if (!vuToken) {
      sleep(randomInt(2, 5)); // Backoff antes de reintentar en la sig. iteración
      return; // Aborta esta iteración si falló el login
    }
  }

  // ==========================================
  // LOAD FLOW (Peticiones con token reutilizado)
  // ==========================================
  const headers = getHeaders(vuToken);

  // 1. Cargar el dashboard principal (stats)
  const resStats = http.get(`${BASE_URL}/api/superadmin/stats`, { headers });
  check(resStats, {
    'stats is 200 or 429': (r) => r.status === 200 || r.status === 429,
  });

  sleep(randomInt(300, 2000) / 1000);

  // 2. Listar eventos
  const resEvents = http.get(`${BASE_URL}/api/superadmin/events?limit=20`, { headers });
  check(resEvents, {
    'events is 200 or 429': (r) => r.status === 200 || r.status === 429,
  });
  
  // Simulamos tiempo de lectura de un humano organizador revisando la lista
  sleep(randomInt(300, 2000) / 1000);
  
  // 3. Reportes globales
  const resFinance = http.get(`${BASE_URL}/api/superadmin/finance-dashboard`, { headers });
  check(resFinance, {
    'finance dashboard is 200, 403 or 429': (r) => [200, 403, 429].includes(r.status),
  });
  
  // Think time antes de que termine el ciclo
  sleep(randomInt(300, 2000) / 1000);
}
