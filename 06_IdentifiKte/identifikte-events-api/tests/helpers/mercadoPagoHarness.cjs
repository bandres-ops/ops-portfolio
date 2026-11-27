const { createPaymentDependencyStubs } = require('./paymentDependencyStubs.cjs');
const { resolveWalletQueryFixture } = require('./paymentWalletQueryFixture.cjs');
const { createPaymentScenarioData } = require('./paymentScenarioData.cjs');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../../src');
const fixedTime = '2026-11-21T12:00:00.000Z';
class FixedDate extends Date {
  constructor(...args) {
    super(...(args.length ? args : [fixedTime]));
  }
  static now() {
    return new Date(fixedTime).getTime();
  }
}

// Synthetic data only. No real DB, provider, email, credential or network access.
const runScenario = async (scenario, { legacySource } = {}) => {
  const trace = [];
  const { event, registration, payment } = await createPaymentScenarioData({ scenario, fixedTime });
  let connection = 0;
  const db = {
    pool: {
      connect: async () => {
        const id = ++connection;
        trace.push(['connect', id]);
        return {
          release: () => trace.push(['release', id]),
          query: async (sql, values = []) => {
            const q = sql.replace(/\s+/g, ' ').trim();
            trace.push(['sql', id, q, values]);
            if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(q)) return { rows: [] };
            if (q.includes('FROM organizations o'))
              return {
                rows: [{ currency: 'ARS', mp_access_token: scenario === 'manual' ? null : 'fake-token' }],
              };
            if (q.includes('FROM event_coupons')) return { rows: [] };
            if (q.includes('pg_advisory_xact_lock')) return { rows: [] };
            if (q.includes('FROM registrations WHERE event_id')) return { rows: [] };
            if (q.startsWith('INSERT INTO registrations_base')) return { rows: [{ ...registration }] };
            if (q.startsWith('UPDATE registrations SET payment_status'))
              return { rows: [{ ...registration, payment_status: 'paid' }] };
            if (q.includes('FROM billing_details'))
              return {
                rows:
                  scenario === 'missing_seller' ? [] : [{ organization_id: 'org-1', mp_user_id: 'seller-1' }],
              };
            const walletResult = resolveWalletQueryFixture({ q, scenario });
            if (walletResult) return walletResult;
            if (q.includes('FROM registrations r'))
              return {
                rows: [
                  {
                    ...registration,
                    event_slug: event.slug,
                    event_name: event.name,
                    event_settings: event.settings,
                  },
                ],
              };
            if (q.startsWith('UPDATE registrations_base'))
              return { rows: [{ ...registration, payment_status: values[1] }] };
            throw new Error('Unstubbed SQL: ' + q);
          },
        };
      },
    },
    applyContext: async (_client, context) => trace.push(['context', context]),
    withTenantTransaction: async (org, fn) => {
      trace.push(['tenant_transaction', org]);
      const c = await db.pool.connect();
      try {
        return await fn(c);
      } finally {
        c.release();
      }
    },
    withPublicTransaction: async (fn) => {
      trace.push(['public_transaction']);
      return fn({ query: async () => ({ rows: [event] }) });
    },
  };
  const effect =
    (name, result) =>
    async (...args) => {
      trace.push([name]);
      return typeof result === 'function' ? result(...args) : result;
    };
  const refunds =
    scenario === 'partial'
      ? [{ status: 'approved', amount: 25 }]
      : scenario === 'full'
      ? [{ status: 'approved', amount: 100 }]
      : [];
  if (scenario === 'wallet_refund') payment.status = 'refunded';
  const { stubs } = await createPaymentDependencyStubs({
    db,
    registration,
    effect,
    event,
    trace,
    scenario,
    payment,
    refunds,
  });
  const cache = new Map();
  function load(filename, text) {
    if (cache.has(filename)) return cache.get(filename).exports;
    const module = { exports: {} };
    cache.set(filename, module);
    const localRequire = (request) => {
      const name = path.basename(request).replace(/\.js$/, '');
      if (Object.hasOwn(stubs, name)) return stubs[name];
      const resolved = path.resolve(path.dirname(filename), request + '.js');
      return load(resolved);
    };
    const wrapper = vm.runInNewContext(
      '(function(require,module,exports){' + (text || fs.readFileSync(filename, 'utf8')) + '\n})',
      { Date: FixedDate, Buffer, console },
      { filename }
    );
    wrapper(localRequire, module, module.exports);
    return module.exports;
  }
  const controller = load(path.join(root, 'controllers/mercadoPagoController.js'), legacySource);
  let status = 200,
    response,
    error;
  const req = {
    params: { slug: 'evento' },
    body: {
      data: { id: 'payment-1' },
      id: 'notification-1',
      user_id: 'seller-1',
      type:
        scenario === 'claim'
          ? 'claim'
          : scenario === 'chargeback'
          ? 'chargeback'
          : scenario === 'unsupported'
          ? 'other'
          : 'payment',
    },
    query: {},
    headers: { 'x-request-id': 'request-1' },
    correlationId: 'correlation-1',
  };
  if (scenario === 'missing_resource') {
    req.body = { type: 'payment', user_id: 'seller-1' };
  }
  if (scenario === 'coupon_failure') req.body.coupon_code = 'BAD';
  const res = {
    status(code) {
      status = code;
      return this;
    },
    json(body) {
      response = body;
      return this;
    },
  };
  const next = (err) => {
    error = { message: err.message, statusCode: err.statusCode, code: err.code };
  };
  const checkout = ['manual', 'free', 'checkout', 'preference_failure', 'coupon_failure'].includes(scenario);
  try {
    await controller[checkout ? 'createRegistrationCheckout' : 'mercadoPagoWebhook'](req, res, next);
  } catch (err) {
    next(err);
  }
  return JSON.parse(JSON.stringify({ status, response, error, trace }));
};
module.exports = { runScenario };
