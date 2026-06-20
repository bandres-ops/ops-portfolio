const { AppError } = require('../middleware/errorHandler');
const {
  FRONTEND_URL,
  MERCADOPAGO_ACCESS_TOKEN,
  MERCADOPAGO_WEBHOOK_URL,
  PUBLIC_API_URL,
  MERCADOPAGO_CURRENCY_ID,
} = require('../config/appConfig');

const MP_API_BASE_URL = 'https://api.mercadopago.com';
const DEFAULT_CURRENCY = MERCADOPAGO_CURRENCY_ID || 'ARS';

const getAccessToken = () => MERCADOPAGO_ACCESS_TOKEN?.trim();

const getPublicBaseUrl = () =>
  MERCADOPAGO_WEBHOOK_URL ||
  PUBLIC_API_URL ||
  FRONTEND_URL;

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

const normalizeAmount = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new AppError('Monto de pago invalido', 500, 'INVALID_PAYMENT_AMOUNT');
  }

  return Number(amount.toFixed(2));
};

const buildPaymentUrls = ({ eventSlug } = {}) => {
  const baseUrl = getPublicBaseUrl();
  const webhookUrl = buildAbsoluteUrl(baseUrl, '/api/public/payments/mercadopago/webhook');

  if (!webhookUrl) {
    throw new AppError(
      'Falta configurar la URL publica para el webhook de Mercado Pago',
      500,
      'MERCADOPAGO_WEBHOOK_URL_REQUIRED'
    );
  }

  const fallbackReturnUrl = FRONTEND_URL || baseUrl;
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
}) => {
  const accessToken = ensureMercadoPagoConfig();
  const paymentUrls = buildPaymentUrls({ eventSlug: event.slug });
  const normalizedAmount = normalizeAmount(amount);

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
    binary_mode: false,
    payer: {
      name: registration.full_name,
      email: registration.email,
    },
  };

  const response = await fetch(`${MP_API_BASE_URL}/checkout/preferences`, {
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
    checkoutUrl: data.init_point || data.sandbox_init_point || null,
    sandboxCheckoutUrl: data.sandbox_init_point || null,
  };
};

const fetchPayment = async (paymentId) => {
  const accessToken = ensureMercadoPagoConfig();
  const normalizedPaymentId = String(paymentId || '').trim();

  if (!normalizedPaymentId) {
    throw new AppError('paymentId es requerido', 400, 'PAYMENT_ID_REQUIRED');
  }

  const response = await fetch(`${MP_API_BASE_URL}/v1/payments/${encodeURIComponent(normalizedPaymentId)}`, {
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
    case 'cancelled':
    case 'rejected':
    case 'voided':
      return 'failed';
    default:
      return 'failed';
  }
};

const getPaymentReferenceId = (payment) =>
  String(payment?.external_reference || payment?.metadata?.registration_id || '').trim();

module.exports = {
  createCheckoutPreference,
  fetchPayment,
  mapMercadoPagoStatus,
  getPaymentReferenceId,
  normalizeAmount,
};
