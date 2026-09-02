import http from 'k6/http';
import { check, sleep } from 'k6';
import { getScenarioOptions, BASE_URL } from '../config.js';
import { getHeaders, login, randomString, randomInt } from '../utils.js';

export const options = getScenarioOptions();

const TEST_EMAIL = __ENV.STAFF_EMAIL;
const TEST_PASSWORD = __ENV.STAFF_PASSWORD;
const EVENT_ID = __ENV.EVENT_ID;

if (!TEST_EMAIL || !TEST_PASSWORD || !EVENT_ID) throw new Error('STAFF_EMAIL, STAFF_PASSWORD and EVENT_ID are required');

// DATA ISOLATION POR VU:
let vuToken = null;

export default function () {
  // ==========================================
  // AUTH FLOW (Solo se ejecuta 1 vez por VU)
  // ==========================================
  if (!vuToken) {
    vuToken = login(TEST_EMAIL, TEST_PASSWORD);
    if (!vuToken) {
      sleep(randomInt(300, 2000) / 1000); // Backoff si el staff no se puede loguear
      return; 
    }
  }

  // ==========================================
  // LOAD FLOW (Peticiones con token reutilizado)
  // ==========================================
  const headers = getHeaders(vuToken);

  // 1. Simular escaneo QR
  const qrData = __ENV.VALID_QR || `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjEyMyJ9.${randomString(20)}`;
  
  const scanPayload = JSON.stringify({
    qrData,
    location: { lat: -34.6, lng: -58.3 }
  });

  const resScan = http.post(`${BASE_URL}/api/admin/${EVENT_ID}/scanner/scan`, scanPayload, { headers });
  
  check(resScan, {
    'scan processed (200, 400, 403 or 429)': (r) => [200, 400, 403, 429].includes(r.status), // 400 is expected for fake QR
  });
  
  // El Staff no escanea a milisegundos, pausa humana en molinetes:
  sleep(randomInt(300, 2000) / 1000); 
}
