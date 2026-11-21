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
  const event = {
    id: 'event-1',
    organization_id: 'org-1',
    name: 'Evento',
    slug: 'evento',
    price: scenario === 'free' ? 0 : 100,
    currency: 'ARS',
    capacity: 50,
    occupied_spots: 0,
    end_date: '2027-01-01T00:00:00Z',
    status: 'active',
    settings: { allow_offline_payments: scenario === 'manual' },
  };
  const registration = {
    id: 'registration-1',
    event_id: event.id,
    organization_id: event.organization_id,
    participant_profile_id: 'profile-1',
    full_name: 'Participante',
    email: 'participant@example.test',
    phone: '555',
    ticket_type: 'General',
    ticket_price: event.price,
    buyer_total: event.price,
    base_amount: event.price,
    identifikte_fee_amount: 0,
    currency: 'ARS',
    additional_data: {},
    payment_status: ['already_paid', 'partial', 'full', 'unknown_refund', 'paid_pending'].includes(scenario)
      ? 'paid'
      : scenario === 'terminal'
      ? 'refunded'
      : 'pending',
    qr_code: ['already_paid', 'partial', 'full', 'unknown_refund', 'paid_pending', 'terminal'].includes(
      scenario
    )
      ? 'historical-qr'
      : null,
    paid_at: null,
    created_at: fixedTime,
  };
  const payment = {
    id: 'payment-1',
    status:
      scenario === 'terminal'
        ? 'approved'
        : ['partial', 'full', 'unknown_refund'].includes(scenario)
        ? 'refunded'
        : scenario === 'paid_pending'
        ? 'pending'
        : scenario === 'negative'
        ? 'charged_back'
        : 'approved',
    collector_id: scenario === 'wrong_seller' ? 'other-seller' : 'seller-1',
    external_reference: ['wallet', 'wallet_refund', 'wallet_missing'].includes(scenario)
      ? 'WALLET_wallet-tx-1'
      : registration.id,
    metadata: {},
    transaction_amount: 100,
    currency_id: 'ARS',
  };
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
            if (q.includes('SELECT wt.wallet_id'))
              return {
                rows:
                  scenario === 'wallet_missing' ? [] : [{ wallet_id: 'wallet-1', organization_id: 'org-1' }],
              };
            if (q.includes('SELECT id FROM wallets')) return { rows: [{ id: 'wallet-1' }] };
            if (q.includes('SELECT * FROM wallet_transactions'))
              return {
                rows: [
                  {
                    id: 'wallet-tx-1',
                    amount: 100,
                    reference_id: scenario === 'wallet_refund' ? 'payment-1' : 'PENDING',
                  },
                ],
              };
            if (q.includes("type = 'REFUND'")) return { rows: [] };
            if (/^(UPDATE wallets|UPDATE wallet_transactions|INSERT INTO wallet_transactions)/.test(q))
              return { rows: [] };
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
  const stubs = {
    database: db,
    errorHandler: {
      AppError: class extends Error {
        constructor(message, statusCode, code) {
          super(message);
          this.statusCode = statusCode;
          this.code = code;
        }
      },
    },
    registrationFormSchema: {
      normalizeRegistrationFormSchema: (x) => x,
      makePublicRegistrationAccountNeutral: (x) => x,
      projectSchemaByMode: () => ({ fields: [] }),
      validateRegistrationSubmission: () => ({
        coreValues: {
          full_name: registration.full_name,
          email: registration.email,
          phone: registration.phone,
          ticket_type: registration.ticket_type,
        },
        additionalData: {},
      }),
      calculateRegistrationTotal: () => 0,
    },
    registrationQrCode: {
      ensureRegistrationQrCode: effect('ensure_qr', {
        qrCode: 'qr-result',
        qrImageUrl: 'qr-image',
        qrKey: 'qr-key',
      }),
    },
    registrationEmail: { queueRegistrationQrEmail: effect('queue_qr_email', { id: 'email-job' }) },
    pendingPaymentEmail: {},
    registrationCore: {
      ensureGuestAccount: effect('guest_account', { id: 'attendee-1' }),
      loadEventForCheckout: effect('load_event', event),
      getConsumedOptions: async () => ({}),
    },
    eventCompletion: { assertEventRegistrationsOpen: () => {} },
    registrationParticipantService: {
      resolveRegistrationParticipant: effect('resolve_participant', { id: 'profile-1' }),
    },
    participantProfileNameService: { syncRegistrationProfileNames: effect('sync_profile_name') },
    checkLimits: { checkOrgLimit: async () => {} },
    mercadoPagoService: {
      verifyWebhookSignature: () => {
        trace.push(['verify_signature']);
        if (scenario === 'bad_signature')
          throw Object.assign(new Error('Firma inválida'), { statusCode: 403, code: 'INVALID_SIGNATURE' });
      },
      normalizeAmount: Number,
      mapMercadoPagoStatus: (s) =>
        ({ approved: 'paid', refunded: 'refunded', pending: 'pending', charged_back: 'charged_back' }[s] ||
        'failed'),
      fetchPayment: effect('fetch_payment', payment),
      fetchPaymentRefunds: effect('fetch_refunds', refunds),
      fetchChargeback: effect('fetch_chargeback', { id: 'case-1', payment_id: 'payment-1' }),
      fetchClaim: effect('fetch_claim', { id: 'case-1', resource: 'payment', resource_id: 'payment-1' }),
      getPaymentReferenceId: (p) => p.external_reference,
      createCheckoutPreference: effect('create_preference', { id: 'preference-1' }),
    },
    planResolutionService: { resolveEventBillingContext: async () => ({ feePercent: 0 }) },
    ticketPricing: {
      calculateTicketPrice: ({ baseAmount }) => ({
        baseAmount,
        identifikteFeeAmount: 0,
        buyerTotal: baseAmount,
      }),
      currencyFractionDigits: () => 2,
      normalizePriceMode: () => 'included',
      resolveConfiguredTicket: () => null,
      roundCents: () => 0,
    },
    featureEntitlementService: { hasFeature: async () => true },
    emergencyControlService: { assertPublicRegistrationAllowed: async () => {} },
    logger: { logger: { warn: () => {}, error: () => {} } },
    env: { PAYMENTS_ENABLED: true },
    bcryptjs: {},
    jsonwebtoken: {},
    crypto: { randomUUID: () => 'generated-id' },
    magicLinkService: {
      createPersistedMagicLink: effect('magic_link', { token: 'magic-token', tokenHash: 'magic-hash' }),
      deletePersistedMagicLink: effect('delete_magic_link'),
    },
    providerWebhookReceiptService: {
      claimWebhookReceipt: effect('claim_receipt', {
        duplicate: scenario === 'duplicate',
        receipt: { id: 'receipt-1' },
      }),
      finishWebhookReceipt: async (_id, status, _error, { client } = {}) =>
        trace.push(['finish_receipt', status, Boolean(client)]),
    },
    tenantContext: {
      runWithGlobalContext: async (context, fn) => {
        trace.push(['global_context', context]);
        return fn();
      },
    },
    financialLedgerService: {
      recordCheckoutCreated: effect('checkout_ledger'),
      recordProviderPaymentEvent: effect('payment_ledger'),
      recordPartialProviderRefunds: effect('refund_ledger'),
      reconcileProviderSnapshot: () => ({
        expectedAmount: 100,
        providerAmount: 100,
        matched: scenario !== 'amount_mismatch',
        mismatches: scenario === 'amount_mismatch' ? ['amount'] : [],
        processorFee: 5,
      }),
    },
    paymentContexts: { WEBHOOK_RECEIPT_DOMAINS: { ticketing: 'ticketing' } },
    automationTriggerService: { observeCapacityThresholds: effect('capacity_observation') },
    paymentAutomationService: {
      PAYMENT_TRANSITIONS: { REFUND: 'refund', CHARGEBACK: 'chargeback' },
      recordPaymentAutomationEvent: effect('payment_automation'),
    },
    cryptoService: { decryptIfEncrypted: (x) => x },
    mercadoPagoCredentialService: { getOrganizationAccessToken: effect('access_token', 'fake-token') },
    ticketCheckoutPreferenceService: {
      createOrRecoverPreference: async ({ createPreference }) => {
        if (scenario === 'preference_failure') throw new Error('provider down');
        return createPreference();
      },
    },
    paymentDisputeService: { saveDisputeSnapshot: effect('save_dispute') },
  };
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
