// Configuración base para todos los tests de carga en k6

export const BASE_URL = __ENV.API_URL || 'http://localhost:3000';

const target = new URL(BASE_URL);
if (String(__ENV.APP_ENV || '').toLowerCase() === 'production'
  || /(^|\.)api\.identifikte\.com$/i.test(target.hostname)) {
  throw new Error('Refusing performance test: production target detected');
}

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
        { duration: '2m', target: 5 }, // Reducido para respetar Rate Limiter local
        { duration: '5m', target: 5 },
        { duration: '2m', target: 0 },
      ],
    },
    stress: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 10 }, 
        { duration: '5m', target: 10 },
        { duration: '2m', target: 20 }, // Pico que debería empezar a triggerear 429s controladamente
        { duration: '5m', target: 20 },
        { duration: '2m', target: 0 },
      ],
    },
    spike: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '10s', target: 5 },
        { duration: '1m', target: 5 },
        { duration: '10s', target: 50 }, // Pico súbito (Rate limit bloquea la mayoría, se testea resiliencia del backend)
        { duration: '3m', target: 50 },
        { duration: '10s', target: 5 },
        { duration: '3m', target: 5 },
        { duration: '10s', target: 0 },
      ],
    },
    soak: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 3 },
        { duration: '2h', target: 3 },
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
