const Module = require('node:module');
const request = require('supertest');
const { tenantStore } = require('../../src/middleware/tenantContext');
const originalLoad = Module._load;
const auth = require('../../src/middleware/auth');
const db = require('../../src/config/database');
const queries = [];
const webhookContexts = [];
db.pool.connect = async () => ({
  query: async (sql) => {
    webhookContexts.push(tenantStore.getStore()?.scope);
    return { rows: sql.includes('INSERT INTO provider_webhook_receipts') ? [{ id: 'fixture-receipt' }] : [] };
  },
  release() {},
});
db.query = async (sql, params) => {
  const org = params?.[0];
  queries.push(org);
  if (sql.includes('SELECT action')) return { rows: [] };
  if (sql.includes('SELECT to_email')) return { rows: [{ to_email: `${org}@example.test`, subject: 'Fixture', provider: 'fake', status: 'sent', created_at: '2026-01-01' }] };
  if (sql.includes('AS currency')) return { rows: [{ currency: 'ARS', total: org === 'org-a' ? '111' : '222' }] };
  return { rows: [{ total: org === 'org-a' ? '11' : '22' }] };
};
const authenticate = (req, res, next) => {
  if (!req.headers['x-fixture-org']) return res.status(401).json({ error: 'NO_TOKEN' });
  req.user = { id: 'fixture-user', role: 'owner', organizationId: req.headers['x-fixture-org'] };
  return tenantStore.run({ scope: 'tenant', organizationId: req.user.organizationId }, next);
};
Module._load = function (id, parent, ...args) {
  if (id.endsWith('/middleware/auth')) return { ...auth, requireAuth: authenticate };
  return originalLoad.call(this, id, parent, ...args);
};
const app = require('../../src/app');
Module._load = originalLoad;
(async () => {
  const outcomes = [];
  for (const endpoint of ['dashboard', 'logs']) {
    const a = await request(app).get(`/api/organization/metrics/${endpoint}`).set('x-fixture-org', 'org-a');
    const b = await request(app).get(`/api/organization/metrics/${endpoint}`).set('x-fixture-org', 'org-b');
    outcomes.push({ endpoint, a: a.body, b: b.body, status: [a.status, b.status], cache: b.headers['cache-control'] });
  }
  const webhook = await request(app).post('/api/organization/billing/mercadopago/webhook').send({ type: 'payment', data: { id: 'fake' } });
  const privateRoute = await request(app).get('/api/organization/billing/subscription');
  const timestamp = Math.floor(Date.now() / 1000);
  const digest = require('node:crypto').createHmac('sha256', process.env.MERCADOPAGO_WEBHOOK_SECRET)
    .update(`id:123;request-id:fixture-provider-call;ts:${timestamp};`).digest('hex');
  const signed = await request(app).post('/api/organization/billing/mercadopago/webhook')
    .set('x-request-id', 'fixture-provider-call').set('x-signature', `ts=${timestamp},v1=${digest}`)
    .send({ type: 'fixture_unknown', data: { id: '123' } });
  console.log(JSON.stringify({ outcomes, queries, webhook: webhook.status, privateRoute: privateRoute.status, signed: signed.status, webhookContexts }));
  process.exit(0);
})().catch((error) => { console.error(error.message); process.exit(1); });
