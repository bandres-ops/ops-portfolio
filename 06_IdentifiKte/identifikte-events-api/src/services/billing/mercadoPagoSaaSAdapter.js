const { AppError } = require('../../middleware/errorHandler');
const {
  FRONTEND_URL,
  MERCADOPAGO_ACCESS_TOKEN,
  MERCADOPAGO_WEBHOOK_URL
} = require('../../config/appConfig');
const db = require('../../config/database');

const MP_API_BASE_URL = 'https://api.mercadopago.com';

class MercadoPagoSaaSAdapter {
  static getAccessToken() {
    const token = MERCADOPAGO_ACCESS_TOKEN?.trim();
    if (!token) throw new AppError('Mercado Pago no configurado', 500);
    return token;
  }

  /**
   * Crea un plan de suscripción recurrente en Mercado Pago (Preapproval Plan).
   */
  static async createSubscriptionPlan(planDetails) {
    const accessToken = this.getAccessToken();
    const billingInterval = Number(planDetails.interval_count || 1);
    const billingType = String(planDetails.interval_type || 'months');

    const payload = {
      reason: `Suscripción SaaS IdentifiKte - Plan ${planDetails.name}`,
      auto_recurring: {
        frequency: billingInterval,
        frequency_type: billingType,
        transaction_amount: Number(planDetails.price),
        currency_id: 'ARS'
      },
      back_url: `${FRONTEND_URL}/superadmin/billing/success`
    };

    const res = await fetch(`${MP_API_BASE_URL}/preapproval_plan`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok) {
      throw new AppError(data.message || 'Error creando plan en Mercado Pago', 502, 'MP_PLAN_ERROR', data);
    }

    return data.id; // preapproval_plan_id
  }

  /**
   * Suscribe a una Organización a un plan recurrente.
   */
  static async createSubscription(organization, plan, preapprovalPlanId) {
    const accessToken = this.getAccessToken();
    
    // Si no tenemos el preapprovalPlanId creado previamente (en entorno de desarrollo),
    // creamos uno al vuelo, o usamos checkout normal. Aquí usaremos /preapproval.
    
    const payerEmail = String(organization.billing_email || organization.owner_email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payerEmail)) {
      throw new AppError('No hay un email de facturación válido para iniciar el checkout.', 400, 'PAYER_EMAIL_REQUIRED');
    }

    const payload = {
      preapproval_plan_id: preapprovalPlanId,
      payer_email: payerEmail,
      back_url: `${FRONTEND_URL}/settings/billing/success`,
      reason: `Suscripción ${plan.name} - ${organization.name}`,
      external_reference: organization.id
    };

    const res = await fetch(`${MP_API_BASE_URL}/preapproval`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok) {
      throw new AppError(data.message || 'Error creando suscripción en Mercado Pago', 502, 'MP_SUBSCRIPTION_ERROR', data);
    }

    return {
      subscriptionId: data.id,
      initPoint: data.init_point
    };
  }

  /**
   * Cancela una suscripción activa
   */
  static async cancelSubscription(subscriptionId) {
    const accessToken = this.getAccessToken();
    
    const res = await fetch(`${MP_API_BASE_URL}/preapproval/${subscriptionId}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ status: 'cancelled' })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new AppError(data.message || 'Error cancelando suscripción en Mercado Pago', 502, 'MP_CANCEL_ERROR', data);
    }

    return data;
  }
}

module.exports = MercadoPagoSaaSAdapter;
