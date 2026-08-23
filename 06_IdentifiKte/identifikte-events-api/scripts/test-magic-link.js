process.env.NODE_ENV = 'test';
require('dotenv').config();
const request = require('supertest');
const crypto = require('crypto');
const app = require('../src/app');
const db = require('../src/config/database');

// Interceptamos la conexión real a BD para aislar la prueba de dependencias reales
const originalConnect = db.pool.connect;
let mockScenario = '';
let enqueuedEmail = null;
let savedTokenHash = '';

db.pool.connect = async () => {
  return {
    query: async (queryText, params) => {
      const query = queryText.toLowerCase().replace(/\s+/g, ' ');

      if (query.includes('select id, email, full_name from attendees where email')) {
        if (mockScenario === 'email-exists') {
          return { rows: [{ id: 'attendee-1', email: params[0], full_name: 'Test Attendee' }] };
        }
        if (mockScenario === 'email-missing') {
          return { rows: [] };
        }
      }

      if (query.includes('insert into magic_link_tokens')) {
        savedTokenHash = params[0]; // guardamos el hash insertado
        return { rowCount: 1 };
      }

      if (query.includes('insert into email_jobs')) {
        enqueuedEmail = JSON.parse(params[2]); // guardamos el payload (es $3)
        return { rowCount: 1, rows: [{ id: 1 }] };
      }

      if (query.includes('select token_hash, attendee_id, expires_at from magic_link_tokens')) {
        if (mockScenario === 'valid-token') {
          return { rows: [{ token_hash: params[0], attendee_id: 'attendee-1', expires_at: new Date(Date.now() + 100000) }] };
        }
        if (mockScenario === 'expired-token') {
          return { rows: [{ token_hash: params[0], attendee_id: 'attendee-1', expires_at: new Date(Date.now() - 100000) }] };
        }
        if (mockScenario === 'used-token') {
          return { rows: [] }; // no lo encuentra porque ya se borró
        }
      }

      if (query.includes('delete from magic_link_tokens')) {
        return { rowCount: 1 };
      }

      if (query.includes('select * from attendees where id')) {
        return { rows: [{ id: 'attendee-1', email: 'test@example.com', full_name: 'Test Attendee' }] };
      }

      if (query.includes('insert into attendee_refresh_sessions')) {
        return { rowCount: 1, rows: [{ family_id: 'family-1' }] };
      }

      // Ignore begins/commits
      return { rows: [], rowCount: 0 };
    },
    release: () => {},
  };
};

function getRandomIp() {
  return Array.from({length: 4}, () => Math.floor(Math.random() * 256)).join('.');
}

async function runTests() {
  console.log('--- Corriendo Tests de Magic Link ---');
  
  const testIp = getRandomIp();

  // 1. Email Existente
  mockScenario = 'email-exists';
  let res = await request(app)
    .post('/api/attendee/auth/request-magic-link')
    .set('X-Forwarded-For', testIp)
    .send({ email: 'test@example.com' });
  console.log('Email existente:', res.statusCode === 200 && res.body.success ? '✅ PASSED 200' : '❌ FAILED');
  if (res.statusCode !== 200 || !res.body.success) {
    console.error('Failure Response:', res.statusCode, res.body);
  }
  if (!enqueuedEmail) console.error('❌ FAILED: El email no se encoló');

  // Guardamos el token generado por el backend que vino en el correo
  const emailBody = enqueuedEmail ? enqueuedEmail.html : '';
  const tokenMatch = emailBody.match(/token=([a-fA-F0-9]+)/);
  const rawToken = tokenMatch ? tokenMatch[1] : null;
  if (rawToken) {
    console.log('Token extraído del email mockeado:', rawToken.substring(0, 8) + '...');
  } else {
    console.error('❌ No se encontró token en el email.');
    console.error('enqueuedEmail object:', JSON.stringify(enqueuedEmail, null, 2));
  }

  // 2. Email Inexistente
  mockScenario = 'email-missing';
  enqueuedEmail = null;
  let res2 = await request(app)
    .post('/api/attendee/auth/request-magic-link')
    .set('X-Forwarded-For', testIp)
    .send({ email: 'nobody@example.com' });
  console.log('Email inexistente (indistinguible):', res2.statusCode === 200 && res2.body.success ? '✅ PASSED 200' : '❌ FAILED');
  if (enqueuedEmail) console.error('❌ FAILED: Se encoló un email para un usuario inexistente (enumeración de correos)');

  // 3. Login con Token Correcto
  mockScenario = 'valid-token';
  let res3 = await request(app)
    .post('/api/attendee/auth/magic-login')
    .set('X-Forwarded-For', testIp)
    .send({ token: rawToken });
  console.log('Login con Token Crudo Valido:', res3.statusCode === 200 && res3.body.data.accessToken ? '✅ PASSED 200' : '❌ FAILED');

  // 4. Login con Token Inválido o Usado
  mockScenario = 'used-token';
  let res4 = await request(app)
    .post('/api/attendee/auth/magic-login')
    .set('X-Forwarded-For', testIp)
    .send({ token: rawToken });
  console.log('Login con Token Usado/Inválido:', res4.statusCode === 401 && res4.body.error.message.includes('inválido') ? '✅ PASSED 401' : '❌ FAILED');

  // 5. Login con Token Expirado
  mockScenario = 'expired-token';
  let res5 = await request(app)
    .post('/api/attendee/auth/magic-login')
    .set('X-Forwarded-For', testIp)
    .send({ token: rawToken });
  console.log('Login con Token Expirado:', res5.statusCode === 401 && res5.body.error.message.includes('expirado') ? '✅ PASSED 401' : '❌ FAILED');

  process.exit(0);
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
