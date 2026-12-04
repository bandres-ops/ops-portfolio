const GatewayAdapter = require('./gatewayAdapter');
const { AppError } = require('../../middleware/errorHandler');
const db = require('../../config/database');
const { logger } = require('../../config/logger');
const { decrypt } = require('../cryptoService');
const {
  MERCADOPAGO_ACCESS_TOKEN,
  FRONTEND_URL,
  APP_BASE_URL
} = require('../../config/appConfig');

const MP_API_BASE_URL = 'https://api.mercadopago.com';
const CHECKOUT_REQUEST_TIMEOUT_MS = 15000;

const normalizePayerEmail = (value) => {
  const email = String(value || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError('No hay un email de facturación válido para iniciar el checkout.', 400, 'PAYER_EMAIL_REQUIRED');
  }
  return email;
};

class MercadoPagoBillingAdapter extends GatewayAdapter {
  constructor(config = {}) {
    super(config);
    this.providerName = 'mercadopago';
  }

  async _getAccessToken() {
    try {
      const res = await db.query(`SELECT value FROM system_settings WHERE key = 'global_billing'`);
      if (res.rows.length > 0) {
        const val = res.rows[0].value;
        if (val.enabled && val.mercadopago_token) {
           return decrypt(val.mercadopago_token);
        }
      }
    } catch (err) {
      logger.error({ err }, 'Failed to read MP token from DB, falling back to ENV');
    }

    const token = MERCADOPAGO_ACCESS_TOKEN?.trim();
    if (!token) {
      throw new AppError('Mercado Pago no esta configurado', 500);
    }
    return token;
  }

  async createSubscriptionCheckout(subscription, plan, context = {}) {
    const token = await this._getAccessToken();
    
    if (token === 'TEST') {
      return {
        checkoutUrl: 'https://sandbox.mercadopago.com/checkout/mock-subscription',
        providerSubscriptionId: `mock-sub-${subscription.id}`,
      };
    }
    
    // Webhook for SaaS billing
    const webhookUrl = `${APP_BASE_URL || FRONTEND_URL}/api/organization/billing/mercadopago/webhook`;

    const billingInterval = Number(plan.interval_count || 1);
    const billingType = String(plan.interval_type || 'months');

    const payload = {
      reason: `Suscripción al Plan ${plan.name} - IdentifiKte SaaS`,
      auto_recurring: {
        frequency: billingInterval,
        frequency_type: billingType,
        transaction_amount: Number(plan.price),
        currency_id: 'ARS',
      },
      back_url: `${FRONTEND_URL}/saas-panel/billing`,
      external_reference: subscription.id,
      payer_email: normalizePayerEmail(context.payerEmail || subscription.payer_email),
      status: 'pending',
    };

    const response = await fetch(`${MP_API_BASE_URL}/preapproval`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new AppError(data.message || 'Error al crear la suscripción en MP', 502, 'MP_PREAPPROVAL_ERROR', data);
    }

    return {
      checkoutUrl: data.init_point,
      providerSubscriptionId: data.id,
    };
  }

  async getSubscription(providerSubscriptionId) {
    const token = await this._getAccessToken();
    const response = await fetch(`${MP_API_BASE_URL}/preapproval/${encodeURIComponent(providerSubscriptionId)}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(CHECKOUT_REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new AppError('No se pudo verificar la suscripción en Mercado Pago.', 502, 'SAAS_PROVIDER_UNAVAILABLE');
    return response.json();
  }

  async findSubscriptionByReference(subscriptionId) {
    const token = await this._getAccessToken();
    const matches = [];
    // Historical rows may lack the provider ID. Scan a complete, bounded set
    // before treating absence as proof; a partial search cannot allow a POST.
    for (let offset = 0; offset < 300; offset += 100) {
      const query = new URLSearchParams({ limit: '100', offset: String(offset) });
      const response = await fetch(`${MP_API_BASE_URL}/preapproval/search?${query}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(CHECKOUT_REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) throw new AppError('No se pudo verificar la suscripción anterior.', 502, 'SAAS_PROVIDER_UNAVAILABLE');
      const data = await response.json();
      if (!Array.isArray(data.results) || !Number.isInteger(data.paging?.total)
        || data.paging.total < 0 || data.paging.offset !== offset) break;
      matches.push(...data.results.filter((item) => String(item.external_reference) === String(subscriptionId)));
      if (offset + data.results.length >= data.paging.total) {
        const live = matches.filter((item) => item.status !== 'cancelled');
        if (live.length > 1) break;
        return live[0] || matches[0] || null;
      }
      if (data.results.length < 100) break;
    }
    throw new AppError('La suscripción anterior necesita verificación para evitar un cobro duplicado.', 409, 'SUBSCRIPTION_CHECKOUT_PENDING_REVIEW');
  }

  async charge(amount, currency = 'ARS', source = {}, context = {}) {
    const token = await this._getAccessToken();
    
    if (token === 'TEST') {
      return {
        checkoutUrl: 'https://sandbox.mercadopago.com/checkout/mock-one-off',
        preferenceId: `mock-pref-${context.invoiceId}`,
      };
    }
    
    const webhookUrl = `${APP_BASE_URL || FRONTEND_URL}/api/organization/billing/mercadopago/webhook`;

    const payload = {
      items: [
        {
          id: context.invoiceId,
          title: context.description || 'Pago de Prorrateo - IdentifiKte SaaS',
          quantity: 1,
          unit_price: Number(amount),
          currency_id: currency,
        },
      ],
      external_reference: context.invoiceId,
      metadata: {
        invoice_id: context.invoiceId,
        organization_id: context.organization_id,
        is_saas_billing: true
      },
      notification_url: webhookUrl,
      back_urls: {
        success: `${FRONTEND_URL}/saas-panel/billing`,
        failure: `${FRONTEND_URL}/saas-panel/billing`,
        pending: `${FRONTEND_URL}/saas-panel/billing`,
      },
      auto_return: 'approved',
    };

    const response = await fetch(`${MP_API_BASE_URL}/checkout/preferences`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new AppError(data.message || 'Error al crear la preferencia en MP', 502, 'MP_PREFERENCE_ERROR', data);
    }

    return {
      checkoutUrl: data.init_point,
      preferenceId: data.id,
    };
  }

  async createCheckout(invoice, context = {}) {
    if (!invoice.currency) {
      throw new AppError('No se puede iniciar el pago: la moneda histórica de esta factura no está registrada.', 409, 'INVOICE_CURRENCY_REQUIRED');
    }
    const token = await this._getAccessToken();
    const description = context.description || invoice.description;
    const payerEmail = normalizePayerEmail(context.payerEmail || invoice.payer_email);
    
    if (token === 'TEST') {
      return {
        checkoutUrl: 'https://sandbox.mercadopago.com/checkout/mock-one-off',
        preferenceId: `mock-pref-${invoice.id}`,
      };
    }
    
    const webhookUrl = `${APP_BASE_URL || FRONTEND_URL}/api/organization/billing/mercadopago/webhook`;

    const payload = {
      items: [
        {
          id: invoice.id,
          title: description || 'Pago de Prorrateo - IdentifiKte SaaS',
          quantity: 1,
          unit_price: Number(invoice.amount),
          currency_id: invoice.currency,
        },
      ],
      payer: {
        email: payerEmail,
      },
      external_reference: context.externalReference || invoice.id,
      metadata: {
        invoice_id: invoice.id,
        organization_id: invoice.organization_id,
        checkout_attempt_id: context.checkoutAttemptId,
        is_saas_billing: true
      },
      notification_url: webhookUrl,
      back_urls: {
        success: `${FRONTEND_URL}/saas-panel/billing`,
        failure: `${FRONTEND_URL}/saas-panel/billing`,
        pending: `${FRONTEND_URL}/saas-panel/billing`,
      },
      auto_return: 'approved',
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), CHECKOUT_REQUEST_TIMEOUT_MS);
    let response;
    try {
      response = await fetch(`${MP_API_BASE_URL}/checkout/preferences`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    const data = await response.json();

    if (!response.ok) {
      throw new AppError(data.message || 'Error al crear la preferencia en MP', 502, 'MP_PREFERENCE_ERROR', data);
    }

    return {
      checkoutUrl: data.init_point,
      preferenceId: data.id,
    };
  }

  async findCheckoutByExternalReference(externalReference, checkoutAttemptId) {
    const token = await this._getAccessToken();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), CHECKOUT_REQUEST_TIMEOUT_MS);
    let response;
    try {
      const query = new URLSearchParams({
        external_reference: String(externalReference),
        limit: '100',
      });
      response = await fetch(`${MP_API_BASE_URL}/checkout/preferences/search?${query.toString()}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    let data = {};
    try {
      data = await response.json();
    } catch (error) {
      throw new AppError('Respuesta inválida al consultar el checkout en Mercado Pago', 502, 'MP_CHECKOUT_LOOKUP_ERROR');
    }

    if (!response.ok) {
      throw new AppError(data.message || 'No se pudo consultar el checkout en Mercado Pago', 502, 'MP_CHECKOUT_LOOKUP_ERROR');
    }

    const results = Array.isArray(data.results) ? data.results : [];
    if (results.length === 0) return null;

    const matching = results.filter((preference) => (
      String(preference?.metadata?.checkout_attempt_id || '') === String(checkoutAttemptId)
    ));
    if (matching.length !== 1) return { ambiguous: true };

    const preference = matching[0];
    if (!preference.id || !preference.init_point) return { ambiguous: true };
    return {
      preferenceId: preference.id,
      checkoutUrl: preference.init_point,
    };
  }

  async createOneOffCheckout(invoice, description) {
    return this.createCheckout(invoice, { description });
  }

  async cancelSubscription(providerSubscriptionId) {
    if (!providerSubscriptionId) return true;

    const current = await this.getSubscription(providerSubscriptionId);
    if (String(current.id) !== String(providerSubscriptionId)) return false;
    if (['cancelled', 'canceled'].includes(current.status)) return true;

    const token = await this._getAccessToken();
    const response = await fetch(`${MP_API_BASE_URL}/preapproval/${encodeURIComponent(providerSubscriptionId)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'cancelled' }),
      signal: AbortSignal.timeout(CHECKOUT_REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      return false;
    }

    const data = await response.json();
    return String(data.id) === String(providerSubscriptionId) && ['cancelled', 'canceled'].includes(data.status);
  }

  async updateSubscriptionAmount(providerSubscriptionId, terms) {
    const token = await this._getAccessToken();
    const response = await fetch(`${MP_API_BASE_URL}/preapproval/${encodeURIComponent(providerSubscriptionId)}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ auto_recurring: { transaction_amount: Number(terms.amount), currency_id: terms.currency,
        frequency: Number(terms.interval_count), frequency_type: terms.interval_type } }),
      signal: AbortSignal.timeout(CHECKOUT_REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new AppError('No se pudo actualizar el acuerdo de cobro.', 502, 'SAAS_PROVIDER_UNAVAILABLE');
    const agreement = await response.json();
    if (String(agreement.id) !== String(providerSubscriptionId)
      || Number(agreement.auto_recurring?.transaction_amount) !== Number(terms.amount)
      || agreement.auto_recurring?.currency_id !== terms.currency
      || Number(agreement.auto_recurring?.frequency) !== Number(terms.interval_count)
      || agreement.auto_recurring?.frequency_type !== terms.interval_type) {
      throw new AppError('El proveedor no confirmó el nuevo importe.', 502, 'SUBSCRIPTION_CONTRACT_REVIEW');
    }
    return agreement;
  }
}

module.exports = MercadoPagoBillingAdapter;
