const GatewayAdapter = require('./gatewayAdapter');
const { AppError } = require('../../middleware/errorHandler');
const {
  MERCADOPAGO_ACCESS_TOKEN,
  FRONTEND_URL,
  APP_BASE_URL
} = require('../../config/appConfig');

const MP_API_BASE_URL = 'https://api.mercadopago.com';

class MercadoPagoBillingAdapter extends GatewayAdapter {
  constructor(config = {}) {
    super(config);
    this.providerName = 'mercadopago';
  }

  _getAccessToken() {
    const token = MERCADOPAGO_ACCESS_TOKEN?.trim();
    if (!token) {
      throw new AppError('Mercado Pago no esta configurado', 500);
    }
    return token;
  }

  async createSubscriptionCheckout(subscription, plan) {
    const token = this._getAccessToken();
    
    if (token === 'TEST') {
      return {
        checkoutUrl: 'https://sandbox.mercadopago.com/checkout/mock-subscription',
        providerSubscriptionId: `mock-sub-${subscription.id}`,
      };
    }
    
    // Webhook for SaaS billing
    const webhookUrl = `${APP_BASE_URL || FRONTEND_URL}/api/organization/billing/mercadopago/webhook`;

    const payload = {
      reason: `Suscripción al Plan ${plan.name} - IdentifiKte SaaS`,
      auto_recurring: {
        frequency: 1,
        frequency_type: 'months',
        transaction_amount: Number(plan.price),
        currency_id: 'ARS',
      },
      back_url: `${FRONTEND_URL}/saas-panel/billing`,
      external_reference: subscription.id,
      payer_email: 'test_user_saas@testuser.com', // In reality, we'd pull the org owner's email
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

  async createOneOffCheckout(invoice, description) {
    const token = this._getAccessToken();
    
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
          currency_id: 'ARS',
        },
      ],
      external_reference: invoice.id,
      metadata: {
        invoice_id: invoice.id,
        organization_id: invoice.organization_id,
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

  async cancelSubscription(providerSubscriptionId) {
    if (!providerSubscriptionId) return true;

    const token = this._getAccessToken();
    const response = await fetch(`${MP_API_BASE_URL}/preapproval/${providerSubscriptionId}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'cancelled' }),
    });

    if (!response.ok) {
      const data = await response.json();
      console.error('Error canceling MP preapproval', data);
      return false;
    }

    return true;
  }
}

module.exports = MercadoPagoBillingAdapter;
