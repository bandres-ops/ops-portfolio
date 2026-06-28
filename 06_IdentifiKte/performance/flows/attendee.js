import http from 'k6/http';
import { check, sleep } from 'k6';
import { getScenarioOptions, BASE_URL } from '../config.js';
import { getHeaders, randomString, randomInt } from '../utils.js';

export const options = getScenarioOptions();

const EVENT_SLUG = __ENV.EVENT_SLUG || 'test-event-123';

export default function () {
  // 1. Ver evento público
  const resEvent = http.get(`${BASE_URL}/api/public/events/${EVENT_SLUG}`);
  const eventFound = check(resEvent, {
    'event is 200': (r) => r.status === 200,
  });
  
  if (!eventFound) {
    sleep(randomInt(2, 5));
    return; // Si no hay evento, aborta iteración actual
  }
  
  const eventId = resEvent.json('data.event.id');
  
  // Simula el usuario leyendo la landing page (Throttling realista)
  sleep(randomInt(2, 6)); 

  // 2. Crear Inscripción (Formulario)
  const regPayload = JSON.stringify({
    eventId: eventId,
    formData: {
      nombre: `LoadTest ${randomString(5)}`,
      email: `test-${randomString(6)}@loadtest.com`,
      dni: `100${randomString(5)}`,
    },
    paymentMethod: 'mercadopago'
  });
  
  const resReg = http.post(`${BASE_URL}/api/public/registrations`, regPayload, { headers: getHeaders() });
  
  check(resReg, {
    'registration is 201': (r) => r.status === 201,
    'has preference ID': (r) => r.json('data.preferenceId') !== undefined || r.json('data.registration.id') !== undefined,
  });
  
  // Simulación: Tiempo en que procesaría MP y se redirigiría (Previene spam loops)
  sleep(randomInt(2, 4));
}
