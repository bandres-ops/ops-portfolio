// Configuración base para todos los tests de carga en k6

export const BASE_URL = __ENV.API_URL || 'http://localhost:3000';

export function getScenarioOptions() {
  const scenario = __ENV.SCENARIO || 'smoke';

  const thresholds = {
    // 95% de los requests deben terminar bajo 500ms
    http_req_duration: ['p(95)<500', 'p(99)<1000'],
    // Tasa de error general debe ser menor al 1%
    http_req_failed: ['rate<0.01'],
  };

  const scenarios = {
    smoke: {
      executor: 'constant-vus',
      vus: 1,
      duration: '1m',
    },
    load: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 50 }, // rampa de subida
        { duration: '5m', target: 50 }, // mantener
        { duration: '2m', target: 0 },  // rampa de bajada
      ],
    },
    stress: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 100 }, // rampa rápida a la media normal
        { duration: '5m', target: 100 },
        { duration: '2m', target: 200 }, // subir a carga límite
        { duration: '5m', target: 200 }, // mantener al límite
        { duration: '2m', target: 300 }, // pico extremo (posible ruptura)
        { duration: '5m', target: 300 }, 
        { duration: '5m', target: 0 },   // rampa de bajada para enfriar
      ],
    },
    spike: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '10s', target: 100 }, // rampa normal
        { duration: '1m', target: 100 },
        { duration: '10s', target: 1000 }, // pico MASIVO súbito de usuarios 
        { duration: '3m', target: 1000 }, // mantener el pico
        { duration: '10s', target: 100 }, // caer estrepitosamente
        { duration: '3m', target: 100 }, 
        { duration: '10s', target: 0 },
      ],
    },
    soak: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 50 }, // rampa a carga moderada
        { duration: '2h', target: 50 }, // correr un largo tiempo para cazar leaks
        { duration: '2m', target: 0 },
      ],
    },
  };

  return {
    scenarios: {
      default: scenarios[scenario],
    },
    thresholds,
  };
}
