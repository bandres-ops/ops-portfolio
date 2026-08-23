process.env.NODE_ENV = 'development'; // We MUST use development because 'test' bypasses rate limiters
require('dotenv').config();
const request = require('supertest');
const app = require('../src/app');
const db = require('../src/config/database');

// Intercept DB connection so it doesn't try to actually do anything
db.pool.connect = async () => {
  return {
    query: async () => ({ rows: [], rowCount: 0 }),
    release: () => {},
  };
};

// We don't care about Redis failing. If Redis isn't configured or running, 
// USE_REDIS will be false or it might try to connect but we just want to test the middleware logic.
// In this case, we rely on the memory store if USE_REDIS is false.

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function runTests() {
  console.log('--- Iniciando pruebas de Rate Limiting por IP e Identidad ---');

  // Test 1: Single IP, multiple requests (IP Limiter)
  // Limit is 10 for attendeeAuthRateLimiter. We'll make 12.
  console.log('\n[TEST 1] Muchas peticiones desde misma IP con distinos emails (IP limit)');
  let ip429s = 0;
  for (let i = 1; i <= 12; i++) {
    const res = await request(app)
      .post('/api/attendee/auth/request-magic-link')
      .set('X-Forwarded-For', '10.0.0.1')
      .send({ email: `test${i}@example.com` });
    
    if (res.status === 429) ip429s++;
  }
  if (ip429s === 2) {
    console.log('✅ PASSED - El IP limiter bloqueó correctamente luego de 10 peticiones.');
  } else {
    console.log(`❌ FAILED - Se esperaban 2 bloqueos 429, hubo ${ip429s}`);
  }

  // Test 2: Multiple IPs, same email (Identity Limiter)
  // Limit is 10 for attendeeAuthIdentityRateLimiter. We'll make 12.
  console.log('\n[TEST 2] Muchas IPs hacia el mismo email (Identity limit)');
  let identity429s = 0;
  for (let i = 1; i <= 12; i++) {
    const res = await request(app)
      .post('/api/attendee/auth/request-magic-link')
      .set('X-Forwarded-For', `10.0.0.${i + 1}`) // Different IP each time
      .send({ email: 'target@example.com' });
    
    if (res.status === 429) identity429s++;
  }
  if (identity429s === 2) {
    console.log('✅ PASSED - El Identity limiter bloqueó correctamente luego de 10 peticiones distribuidas.');
  } else {
    console.log(`❌ FAILED - Se esperaban 2 bloqueos 429 por identidad, hubo ${identity429s}`);
  }

  // Test 3: Normalización de Email
  console.log('\n[TEST 3] Normalización del email (Bypass avoidance)');
  let bypass429s = 0;
  for (let i = 1; i <= 12; i++) {
    const emailVariations = [
      'bypass@example.com',
      ' BYPASS@example.com',
      'bypass@example.com  ',
      'Bypass@EXAMPLE.com',
    ];
    const email = emailVariations[i % 4];

    const res = await request(app)
      .post('/api/attendee/auth/request-magic-link')
      .set('X-Forwarded-For', `10.1.0.${i}`) // Different IP each time
      .send({ email });
    
    if (res.status === 429) bypass429s++;
  }
  if (bypass429s === 2) {
    console.log('✅ PASSED - El Identity limiter normalizó los emails y bloqueó luego de 10 intentos.');
  } else {
    console.log(`❌ FAILED - Se esperaban 2 bloqueos 429 por normalización, hubo ${bypass429s}`);
  }

  // Test 4: Formato del error 429
  console.log('\n[TEST 4] Formato coherente del error HTTP 429');
  const res = await request(app)
    .post('/api/attendee/auth/request-magic-link')
    .set('X-Forwarded-For', '10.0.0.1') // This IP is already blocked from Test 1
    .send({ email: 'test@example.com' });

  if (res.status === 429 && res.body.success === false && res.body.error.code === 'RATE_LIMIT_EXCEEDED') {
    console.log('✅ PASSED - El formato de error es el esperado.');
    console.log(res.body);
  } else {
    console.log('❌ FAILED - Formato incorrecto o no hubo error 429.');
  }

  console.log('\n--- Pruebas finalizadas ---');
  process.exit(0);
}

runTests().catch(console.error);
