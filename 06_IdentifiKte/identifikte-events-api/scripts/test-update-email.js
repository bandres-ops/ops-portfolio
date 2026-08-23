require('dotenv').config();
const request = require('supertest');
const express = require('express');
const adminRoutes = require('../src/routes/admin');
const db = require('../src/config/database');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../src/config/env');

const app = express();
app.use(express.json());

// Fake tenant context middleware since app runs standalone here
const { tenantStore } = require('../src/middleware/tenantContext');
app.use((req, res, next) => {
  req.correlationId = 'test-id';
  next();
});

app.use('/api/events', adminRoutes);
app.use((err, req, res, next) => {
  res.status(err.statusCode || 500).json({ error: err.message });
});

// Mock db.query to return exactly what we need for each scenario
const originalQuery = db.query;
const originalPoolConnect = db.pool.connect;

let mockScenario = '';

db.pool.connect = async () => ({
  query: async (text, params) => db.query(text, params),
  release: () => {},
});

db.query = async (text, params) => {
  const query = text.toLowerCase();
  console.log('[MOCK QUERY]', query, params);

  if (query.includes('select id, email, role, status, token_version, organization_id from users')) {
    // Return mock user based on scenario
    if (mockScenario === 'owner' || mockScenario === 'reg-other-event' || mockScenario === 'reg-not-found') return { rows: [{ id: 'user-1', role: 'owner', organization_id: 'org-1', status: 'active', token_version: 1 }] };
    if (mockScenario === 'staff-with-perm') return { rows: [{ id: 'user-2', role: 'staff', organization_id: 'org-1', status: 'active', token_version: 1 }] };
    if (mockScenario === 'staff-no-perm') return { rows: [{ id: 'user-3', role: 'staff', organization_id: 'org-1', status: 'active', token_version: 1 }] };
    if (mockScenario === 'other-org') return { rows: [{ id: 'user-4', role: 'owner', organization_id: 'org-2', status: 'active', token_version: 1 }] };
  }

  if (query.includes('from events') && query.includes('limit 1')) {
    // requireEventAccess check for owners
    if (mockScenario === 'owner' || mockScenario === 'reg-other-event' || mockScenario === 'reg-not-found') return { rows: [{ id: 'event-1' }] };
    if (mockScenario === 'other-org') return { rows: [] }; // Owner of org-2 accessing org-1's event
  }

  if (query.includes('from staff')) {
    // requireEventAccess check for staff
    if (mockScenario === 'staff-with-perm') return { rows: [{ id: 'staff-1', role: 'coordinator', permissions: { 'registrations.update': true } }] };
    if (mockScenario === 'staff-no-perm') return { rows: [{ id: 'staff-2', role: 'kiosk', permissions: {} }] };
  }

  if (query.includes('from registrations') && query.includes('inner join events')) {
    // check if registration belongs to event
    if (mockScenario === 'reg-other-event' || mockScenario === 'reg-not-found') return { rows: [] };
    return { rows: [{ id: 'reg-1', email: 'old@test.com', event_id: 'event-1' }] };
  }
  
  if (query.includes('update registrations')) {
    return { rows: [{ id: 'reg-1', email: params[0], payment_status: 'pending' }] };
  }

  return { rows: [] };
};

const signToken = (role) => jwt.sign({ id: 'test-user', tokenVersion: 1, role, email: 'test@test.com' }, JWT_SECRET, { expiresIn: '1h' });

async function runTests() {
  console.log('--- Corriendo Tests de Update Email ---');

  // 1. owner/admin autorizado
  mockScenario = 'owner';
  let token = signToken('owner');
  let res = await request(app)
    .patch('/api/events/event-1/registrations/reg-1/email')
    .set('Authorization', `Bearer ${token}`)
    .send({ email: 'new@test.com' });
  console.log('owner/admin autorizado:', res.statusCode === 200 ? '✅ PASSED' : '❌ FAILED', res.statusCode, res.body);

  // 2. staff con permiso
  mockScenario = 'staff-with-perm';
  token = signToken('staff');
  res = await request(app)
    .patch('/api/events/event-1/registrations/reg-1/email')
    .set('Authorization', `Bearer ${token}`)
    .send({ email: 'new@test.com' });
  console.log('staff con permiso:', res.statusCode === 200 ? '✅ PASSED' : '❌ FAILED', res.statusCode);

  // 3. staff sin permiso
  mockScenario = 'staff-no-perm';
  token = signToken('staff');
  res = await request(app)
    .patch('/api/events/event-1/registrations/reg-1/email')
    .set('Authorization', `Bearer ${token}`)
    .send({ email: 'new@test.com' });
  console.log('staff sin permiso:', res.statusCode === 403 ? '✅ PASSED' : '❌ FAILED', res.statusCode);

  // 4. usuario de otra organización
  mockScenario = 'other-org';
  token = signToken('owner');
  res = await request(app)
    .patch('/api/events/event-1/registrations/reg-1/email')
    .set('Authorization', `Bearer ${token}`)
    .send({ email: 'new@test.com' });
  console.log('usuario de otra organización:', res.statusCode === 403 ? '✅ PASSED' : '❌ FAILED', res.statusCode);
  
  // 6. registration de otro evento
  mockScenario = 'reg-other-event';
  token = signToken('owner');
  res = await request(app)
    .patch('/api/events/event-1/registrations/reg-2/email')
    .set('Authorization', `Bearer ${token}`)
    .send({ email: 'new@test.com' });
  console.log('registration de otro evento:', res.statusCode === 404 ? '✅ PASSED' : '❌ FAILED', res.statusCode);

  // 7. registration inexistente
  mockScenario = 'reg-not-found';
  token = signToken('owner');
  res = await request(app)
    .patch('/api/events/event-1/registrations/non-existent/email')
    .set('Authorization', `Bearer ${token}`)
    .send({ email: 'new@test.com' });
  console.log('registration inexistente:', res.statusCode === 404 ? '✅ PASSED' : '❌ FAILED', res.statusCode);

  process.exit(0);
}

runTests();
