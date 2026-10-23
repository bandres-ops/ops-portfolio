const { AppError } = require('../middleware/errorHandler');
const {
  FRONTEND_URL,
  MERCADOPAGO_ACCESS_TOKEN,
  MERCADOPAGO_WEBHOOK_URL,
  MERCADOPAGO_WEBHOOK_SECRET,
  MERCADOPAGO_CURRENCY_ID,
  isDevelopmentLike,
} = require('../config/appConfig');
const crypto = require('crypto');

const MP_API_BASE_URL = process.env.MERCADOPAGO_API_BASE_URL || 'https://api.mercadopago.com';
const DEFAULT_CURRENCY = MERCADOPAGO_CURRENCY_ID || 'ARS';
const MP_API_TIMEOUT_MS = Number(process.env.MERCADOPAGO_API_TIMEOUT_MS) || 10000;

const fetchWithTimeout = async (url, options = {}) => {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), MP_API_TIMEOUT_MS);
  
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(id);
    return response;
  } catch (error) {
    clearTimeout(id);
    if (error.name === 'AbortError' || error.message.includes('abort')) {
      throw new AppError('Timeout en la conexion con MercadoPago', 504, 'MERCADOPAGO_TIMEOUT');
    }
    throw error;
  }
};

const getAccessToken = () => MERCADOPAGO_ACCESS_TOKEN?.trim();

const buildAbsoluteUrl = (baseUrl, pathname) => {
  if (!baseUrl) return null;
  return new URL(pathname, baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`).toString();
};

const ensureMercadoPagoConfig = () => {
  const accessToken = getAccessToken();
  if (!accessToken) {
    throw new AppError(
      'Mercado Pago no esta configurado en el servidor',
      500,
      'MERCADOPAGO_NOT_CONFIGURED'
    );
  }

  return accessToken;
};

const requireOrganizationAccessToken = (token) => {
  const accessToken = String(token || '').trim();
  if (!accessToken) {
    throw new AppError(
      'La organización debe conectar su cuenta de Mercado Pago antes de cobrar entradas.',
      400,
      'MP_ORGANIZATION_ACCOUNT_REQUIRED'
    );
  }
  return accessToken;
};

const normalizeAmount = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new AppError('Monto de pago invalido', 500, 'INVALID_PAYMENT_AMOUNT');
  }

  return Number(amount.toFixed(2));
};

const buildPaymentUrls = ({ eventSlug } = {}) => {
  const webhookUrl = MERCADOPAGO_WEBHOOK_URL;
  const fallbackReturnUrl = FRONTEND_URL;
  const returnPath = eventSlug ? `/public/event/${encodeURIComponent(eventSlug)}` : '/';
  const successUrl = buildAbsoluteUrl(fallbackReturnUrl, returnPath);
  const failureUrl = buildAbsoluteUrl(fallbackReturnUrl, returnPath);
  const pendingUrl = buildAbsoluteUrl(fallbackReturnUrl, returnPath);

  return {
    webhookUrl,
    successUrl,
    failureUrl,
    pendingUrl,
  };
};

const createCheckoutPreference = async ({
  event,
  registration,
  amount,
  currencyId = DEFAULT_CURRENCY,
  tenantToken = null,
  marketplaceFeeAmount = 0,
}) => {
  if (process.env.NODE_ENV === 'test') {
    return {
      preferenceId: `test_pref_${registration.id}`,
      checkoutUrl: 'http://localhost/mock-checkout',
      sandboxCheckoutUrl: 'http://localhost/mock-checkout',
    };
  }

  // Seller preferences must use that organization's OAuth token. The platform
  // credential is never a fallback payee for organization ticket sales.
  const accessToken = requireOrganizationAccessToken(tenantToken);
  const paymentUrls = buildPaymentUrls({ eventSlug: event.slug });
  const normalizedAmount = normalizeAmount(amount);
  const normalizedFee = marketplaceFeeAmount > 0 ? normalizeAmount(marketplaceFeeAmount) : 0;

  if (normalizedFee > normalizedAmount) {
    throw new AppError('La comisión del marketplace supera el total del checkout', 400, 'INVALID_MARKETPLACE_FEE');
  }

  if (normalizedAmount <= 0) {
    return null;
  }

  const payload = {
    items: [
      {
        id: registration.id,
        title: `${event.name} - ${registration.ticket_type || 'Inscripcion'}`,
        quantity: 1,
        unit_price: normalizedAmount,
        currency_id: currencyId,
      },
    ],
    external_reference: registration.id,
    metadata: {
      event_id: event.id,
      event_slug: event.slug,
      registration_id: registration.id,
    },
    notification_url: paymentUrls.webhookUrl,
    back_urls: {
      success: paymentUrls.successUrl,
      failure: paymentUrls.failureUrl,
      pending: paymentUrls.pendingUrl,
    },
    auto_return: 'approved',
    marketplace_fee: normalizedFee > 0 ? normalizedFee : undefined,
    binary_mode: false,
    payer: {
      name: registration.full_name,
      email: registration.email,
    },
  };

  const response = await fetchWithTimeout(`${MP_API_BASE_URL}/checkout/preferences`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new AppError(
      data?.message || data?.error || 'No pudimos crear la preferencia de pago',
      502,
      'MERCADOPAGO_PREFERENCE_ERROR',
      data
    );
  }

  return {
    preferenceId: data.id,
    checkoutUrl: data.init_point,
    sandboxCheckoutUrl: data.sandbox_init_point,
  };
};

// Dispute resources are not payment resources. Keep their lookups explicit so
// a claim/chargeback ID can never be accidentally queried as /v1/payments/{id}.
const fetchSellerResource = async (path, tenantToken, sellerId = null) => {
  const accessToken = requireOrganizationAccessToken(tenantToken);
  const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' };
  if (sellerId) headers['X-Caller-Id'] = String(sellerId);
  const response = await fetchWithTimeout(`${MP_API_BASE_URL}${path}`, { headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new AppError('No pudimos verificar el caso en Mercado Pago.', 503, 'MERCADOPAGO_CASE_LOOKUP_FAILED');
    error.providerStatus = response.status;
    throw error;
  }
  return data;
};

const fetchChargeback = (caseId, tenantToken, sellerId) => (
  fetchSellerResource(`/v1/chargebacks/${encodeURIComponent(String(caseId))}`, tenantToken, sellerId)
);

const fetchClaim = (caseId, tenantToken) => (
  fetchSellerResource(`/post-purchase/v1/claims/${encodeURIComponent(String(caseId))}`, tenantToken)
);

const createWalletTopupPreference = async ({
  event,
  walletTransaction,
  amount,
  currencyId = DEFAULT_CURRENCY,
  tenantToken = null,
  marketplaceFeeAmount = 0,
}) => {
  if (process.env.NODE_ENV === 'test') {
    return {
      preferenceId: `test_topup_${walletTransaction.id}`,
      checkoutUrl: 'http://localhost/mock-checkout-topup',
      sandboxCheckoutUrl: 'http://localhost/mock-checkout-topup',
    };
  }

  const accessToken = requireOrganizationAccessToken(tenantToken);
  const paymentUrls = buildPaymentUrls({ eventSlug: event.slug });
  const normalizedAmount = normalizeAmount(amount);
  const normalizedFee = marketplaceFeeAmount > 0 ? normalizeAmount(marketplaceFeeAmount) : 0;

  if (normalizedAmount <= 0) {
    return null;
  }

  const payload = {
    items: [
      {
        id: walletTransaction.id,
        title: `Recarga de Saldo - ${event.name}`,
        quantity: 1,
        unit_price: normalizedAmount,
        currency_id: currencyId,
      },
    ],
    external_reference: `WALLET_${walletTransaction.id}`,
    metadata: {
      event_id: event.id,
      event_slug: event.slug,
      wallet_tx_id: walletTransaction.id,
      type: 'wallet_topup'
    },
    notification_url: paymentUrls.webhookUrl,
    back_urls: {
      success: paymentUrls.successUrl,
      failure: paymentUrls.failureUrl,
      pending: paymentUrls.pendingUrl,
    },
    auto_return: 'approved',
    marketplace_fee: normalizedFee > 0 ? normalizedFee : undefined,
    binary_mode: false,
  };

  const response = await fetchWithTimeout(`${MP_API_BASE_URL}/checkout/preferences`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new AppError(
      data?.message || data?.error || 'No pudimos crear la preferencia de recarga',
      502,
      'MERCADOPAGO_PREFERENCE_ERROR',
      data
    );
  }

  return {
    preferenceId: data.id,
    checkoutUrl: data.init_point,
    sandboxCheckoutUrl: data.sandbox_init_point,
  };
};


const fetchPayment = async (paymentId, tenantToken = null) => {
  // This endpoint is used by ticketing and wallet webhooks only. SaaS billing
  // has its own provider adapter and its own platform credentials.
  const accessToken = requireOrganizationAccessToken(tenantToken);
  const normalizedPaymentId = String(paymentId || '').trim();

  if (!normalizedPaymentId) {
    throw new AppError('paymentId es requerido', 400, 'PAYMENT_ID_REQUIRED');
  }

  const response = await fetchWithTimeout(`${MP_API_BASE_URL}/v1/payments/${encodeURIComponent(normalizedPaymentId)}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new AppError(
      data?.message || 'No pudimos verificar el pago en Mercado Pago',
      502,
      'MERCADOPAGO_PAYMENT_LOOKUP_ERROR',
      data
    );
  }

  return data;
};

const fetchPaymentRefunds = async (paymentId, tenantToken = null) => {
  const accessToken = requireOrganizationAccessToken(tenantToken);
  const normalizedPaymentId = String(paymentId || '').trim();
  if (!normalizedPaymentId) throw new AppError('paymentId es requerido', 400, 'PAYMENT_ID_REQUIRED');
  const response = await fetchWithTimeout(`${MP_API_BASE_URL}/v1/payments/${encodeURIComponent(normalizedPaymentId)}/refunds`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !Array.isArray(data)) {
    throw new AppError('No pudimos verificar los reembolsos del pago.', 503, 'MERCADOPAGO_REFUNDS_LOOKUP_FAILED');
  }
  return data;
};

const searchPaymentsByExternalReference = async (externalReference, tenantToken) => {
  const token = String(tenantToken || '').trim();
  const reference = String(externalReference || '').trim();
  if (!token || !reference) throw new AppError('Falta la referencia o la cuenta conectada para verificar el pago.', 400, 'PAYMENT_LOOKUP_IDENTITY_REQUIRED');
  const url = new URL(`${MP_API_BASE_URL}/v1/payments/search`);
  url.searchParams.set('external_reference', reference);
  url.searchParams.set('sort', 'date_created');
  url.searchParams.set('criteria', 'desc');
  url.searchParams.set('limit', '10');
  const response = await fetchWithTimeout(url.toString(), { headers: { Authorization: `Bearer ${token}` } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new AppError('No pudimos consultar los pagos asociados en Mercado Pago.', 502, 'MERCADOPAGO_PAYMENT_SEARCH_ERROR', { providerStatus: response.status });
  }
  const results = Array.isArray(data.results) ? data.results : [];
  return results.filter((payment) => String(payment.external_reference || '').trim() === reference);
};

const createFullRefund = async ({ paymentId, tenantToken, idempotencyKey }) => {
  const accessToken = tenantToken || ensureMercadoPagoConfig();
  const normalizedPaymentId = String(paymentId || '').trim();
  const normalizedIdempotencyKey = String(idempotencyKey || '').trim();

  if (!normalizedPaymentId) {
    throw new AppError('paymentId es requerido para solicitar el reembolso', 400, 'PAYMENT_ID_REQUIRED');
  }
  if (!normalizedIdempotencyKey) {
    throw new AppError('La solicitud de reembolso no tiene una clave de idempotencia', 500, 'REFUND_IDEMPOTENCY_REQUIRED');
  }

  if (process.env.NODE_ENV === 'test') {
    return { id: `test_refund_${normalizedPaymentId}`, payment_id: normalizedPaymentId, amount: null };
  }

  let response;
  try {
    response = await fetchWithTimeout(
      `${MP_API_BASE_URL}/v1/payments/${encodeURIComponent(normalizedPaymentId)}/refunds`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'X-Idempotency-Key': normalizedIdempotencyKey,
        },
        body: JSON.stringify({}),
      }
    );
  } catch (error) {
    if (error?.code === 'MERCADOPAGO_TIMEOUT') throw error;
    throw new AppError(
      'No pudimos confirmar el reembolso con Mercado Pago',
      502,
      'MERCADOPAGO_REFUND_RECONCILIATION_REQUIRED'
    );
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const isAmbiguous = response.status === 429 || response.status >= 500;
    throw new AppError(
      data?.message || data?.error || 'Mercado Pago rechazó el reembolso',
      502,
      isAmbiguous ? 'MERCADOPAGO_REFUND_RECONCILIATION_REQUIRED' : 'MERCADOPAGO_REFUND_ERROR',
      { providerStatus: response.status }
    );
  }

  return data;
};

const mapMercadoPagoStatus = (status) => {
  switch (String(status || '').toLowerCase()) {
    case 'approved':
      return 'paid';
    case 'pending':
    case 'in_process':
      return 'pending';
    case 'refunded':
      return 'refunded';
    case 'charged_back':
      return 'charged_back';
    case 'cancelled':
      return 'cancelled';
    case 'rejected':
    case 'voided':
      return 'failed';
    default:
      return 'failed';
  }
};

const getPaymentReferenceId = (payment) =>
  String(payment?.external_reference || payment?.metadata?.registration_id || '').trim();

const verifyWebhookSignature = (req) => {
  const secret = (MERCADOPAGO_WEBHOOK_SECRET || process.env.MERCADOPAGO_WEBHOOK_SECRET)?.trim();
  if (!secret) {
    if (!isDevelopmentLike) {
      throw new AppError('MERCADOPAGO_WEBHOOK_SECRET no configurado. Validación obligatoria en producción.', 500, 'MERCADOPAGO_MISCONFIGURED');
    }
    // Only allow bypass in local development
    return true;
  }

  const signatureHeader = req.headers['x-signature'];
  const requestId = req.headers['x-request-id'];
  const dataId = req.body?.data?.id;

  if (!signatureHeader || !requestId || !dataId) {
    throw new AppError('Faltan cabeceras o datos de firma de Mercado Pago', 403, 'MERCADOPAGO_SIGNATURE_MISSING');
  }

  // Parse x-signature: "ts=1708866173,v1=..."
  const parts = signatureHeader.split(',');
  let ts = '';
  let v1 = '';
  for (const part of parts) {
    const [key, value] = part.split('=');
    if (key === 'ts') ts = value;
    if (key === 'v1') v1 = value;
  }

  if (!ts || !v1) {
    throw new AppError('Firma de Mercado Pago malformada', 403, 'MERCADOPAGO_SIGNATURE_INVALID');
  }

  // Replay Attack protection: reject requests older than 10 minutes or from the future
  const currentTime = Math.floor(Date.now() / 1000);
  const tsInt = parseInt(ts, 10);
  if (currentTime - tsInt > 600) {
    throw new AppError('Replay attack detectado (timestamp expirado)', 403, 'MERCADOPAGO_TIMESTAMP_EXPIRED');
  }
  if (tsInt - currentTime > 300) { // allow 5 mins clock skew
    throw new AppError('Replay attack detectado (timestamp futuro)', 403, 'MERCADOPAGO_TIMESTAMP_FUTURE');
  }

  // Build manifest and compare
  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  const hmac = crypto.createHmac('sha256', secret).update(manifest).digest('hex');

  let isValid = false;
  try {
    isValid = crypto.timingSafeEqual(Buffer.from(hmac, 'utf8'), Buffer.from(v1, 'utf8'));
  } catch {
    isValid = false;
  }

  if (!isValid) {
    throw new AppError('Firma de Mercado Pago invalida', 403, 'MERCADOPAGO_SIGNATURE_MISMATCH');
  }

  return true;
};

module.exports = {
  createCheckoutPreference,
  fetchChargeback,
  fetchClaim,
  createWalletTopupPreference,
  fetchPayment,
  fetchPaymentRefunds,
  searchPaymentsByExternalReference,
  createFullRefund,
  mapMercadoPagoStatus,
  getPaymentReferenceId,
  normalizeAmount,
  requireOrganizationAccessToken,
  verifyWebhookSignature,
};
