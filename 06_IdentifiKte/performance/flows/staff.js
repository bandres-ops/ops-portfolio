import http from 'k6/http';
import { check, sleep } from 'k6';
import { getScenarioOptions, BASE_URL } from '../config.js';
import { getHeaders, login, randomString } from '../utils.js';

export const options = getScenarioOptions();

const TEST_EMAIL = __ENV.STAFF_EMAIL || 'staff@identifikte.com';
const TEST_PASSWORD = __ENV.STAFF_PASSWORD || '123456';
const EVENT_ID = __ENV.EVENT_ID || '1'; // Se requiere un evento válido para el Staff

export function setup() {
  // Intentamos loguear al staff, si falla en entorno de demo devolvemos un token fake 
  // para que k6 siga corriendo y dispare 403/401 en vez de crashear el init.
  let token = 'fake-token';
  try {
    token = login(TEST_EMAIL, TEST_PASSWORD);
  } catch (e) {
    console.error('Login staff failed. Using fake token.');
  }
  return { token };
}

export default function (data) {
  const headers = getHeaders(data.token);

  // 1. Simular escaneo QR
  // En producción el QR es un JWT. Mandamos basura para ver cómo la API ataja masivamente fallos,
  // o pasamos un JWT firmado válido si seteamos __ENV.VALID_QR.
  const qrData = __ENV.VALID_QR || `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjEyMyJ9.${randomString(20)}`;
  
  const scanPayload = JSON.stringify({
    qrData,
    location: { lat: -34.6, lng: -58.3 }
  });

  const resScan = http.post(`${BASE_URL}/api/admin/${EVENT_ID}/scanner/scan`, scanPayload, { headers });
  
  check(resScan, {
    'scan processed (200, 400 or 403)': (r) => [200, 400, 403].includes(r.status), // 400 is expected for fake QR
  });
  
  // El Staff no escanea a milisegundos, pausa humana:
  sleep(0.5); 
}
