const createPaymentDependencyStubs = async ({
  db,
  registration,
  effect,
  event,
  trace,
  scenario,
  payment,
  refunds,
}) => {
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
  return { stubs };
};
module.exports = { createPaymentDependencyStubs };
