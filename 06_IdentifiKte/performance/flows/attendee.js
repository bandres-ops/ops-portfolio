import http from 'k6/http';
import { check, sleep } from 'k6';
import { getScenarioOptions, BASE_URL } from '../config.js';
import { getHeaders, randomString, randomInt } from '../utils.js';

export const options = getScenarioOptions();

const EVENT_SLUG = __ENV.EVENT_SLUG;

if (!EVENT_SLUG) throw new Error('EVENT_SLUG is required');

export default function () {
  // 1. Ver evento público
  const resEvent = http.get(`${BASE_URL}/api/public/events/${EVENT_SLUG}`);
  const eventFound = check(resEvent, {
    'event is 200 or 429': (r) => r.status === 200 || r.status === 429,
  });
  
  if (!eventFound || resEvent.status === 429) {
    sleep(randomInt(300, 2000) / 1000);
    return; // Aborta iteración actual si falla o hay rate limit
  }
  
  const eventId = resEvent.json('data.event.id');
  
  // Simula el usuario leyendo la landing page (Throttling realista)
  sleep(randomInt(300, 2000) / 1000); 

  // 2. Crear Inscripción (Formulario)
  const regPayload = JSON.stringify({
    full_name: `LoadTest ${randomString(5)}`,
    email: `test-${randomString(6)}@loadtest.com`,
    phone: `+5411${Math.floor(Math.random() * 100000000)}`,
    ticket_type: 'General',
  });
  
  const resReg = http.post(`${BASE_URL}/api/public/events/${EVENT_SLUG}/registrations`, regPayload, { headers: getHeaders() });
  
  check(resReg, {
    'registration is 201 or 429': (r) => r.status === 201 || r.status === 429,
    'has preference ID': (r) => r.status === 429 || r.json('data.preferenceId') !== undefined || r.json('data.registration.id') !== undefined,
  });
  
  // Simulación: Tiempo en que procesaría MP y se redirigiría (Previene spam loops)
  sleep(randomInt(300, 2000) / 1000);
}
