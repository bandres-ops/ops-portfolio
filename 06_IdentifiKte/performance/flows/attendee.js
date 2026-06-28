import http from 'k6/http';
import { check, sleep } from 'k6';
import { getScenarioOptions, BASE_URL } from '../config.js';
import { getHeaders, randomString } from '../utils.js';

export const options = getScenarioOptions();

// Se asume un evento ya creado. Para pruebas, crearlo previamente o pasarlo por ENV.
const EVENT_SLUG = __ENV.EVENT_SLUG || 'test-event-123';

export default function () {
  // 1. Ver evento público
  const resEvent = http.get(`${BASE_URL}/api/public/events/${EVENT_SLUG}`);
  const eventFound = check(resEvent, {
    'event is 200': (r) => r.status === 200,
  });
  
  if (!eventFound) {
    sleep(1);
    return; // Si no hay evento, aborta iteración actual
  }
  
  const eventId = resEvent.json('data.event.id');
  sleep(1); // Simula el usuario leyendo la landing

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
  
  const regSuccess = check(resReg, {
    'registration is 201': (r) => r.status === 201,
    'has preference ID': (r) => r.json('data.preferenceId') !== undefined || r.json('data.registration.id') !== undefined,
  });

  // Simulación: El Webhook de MP pega de vuelta (si tuviéramos acceso a la DB o un endpoint de debug)
  // En un entorno 100% E2E, no disparamos el webhook real desde aquí, pero la creación ya carga la DB.
  
  sleep(2);
}
