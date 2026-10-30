const { AppError } = require('../middleware/errorHandler');
const subscriptionService = require('../services/billing/subscriptionService');
const billingService = require('../services/billing/billingService');
const { tenantStore } = require('../middleware/tenantContext');
const { resolveEventAccess } = require('../middleware/auth');
const db = require('../config/database');
const { resolveEventBillingContext, resolveOrganizationBillingContext } = require('../services/billing/planResolutionService');
const { CHECKOUT_PRO_TARIFF_CATALOG } = require('../config/checkoutProTariffCatalog');

const getPricingContext = async (req, res, next) => {
  try {
    const globalUser = ['superadmin', 'saas_owner'].includes(req.user?.role);
    const { eventId, adminId } = req.query;
    const isUuid = (value) => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
    if ((eventId !== undefined && !isUuid(eventId)) || (adminId !== undefined && !isUuid(adminId))) {
      throw new AppError('El contexto de precios no es válido.', 400, 'VALIDATION_ERROR');
    }
    let context;
    if (eventId) {
      const access = await resolveEventAccess(req.user, eventId);
      if (!access.allowed || !access.organizationId) throw new AppError('Acceso denegado.', 403, 'FORBIDDEN');
      context = await resolveEventBillingContext(eventId);
    } else {
      let organizationId = tenantStore.getStore()?.organizationId;
      if (adminId) {
        if (!globalUser) throw new AppError('Acceso denegado.', 403, 'FORBIDDEN');
        const result = await db.query("SELECT organization_id FROM users WHERE id = $1 AND role IN ('admin','owner') AND status = 'active'", [adminId]);
        organizationId = result.rows[0]?.organization_id;
      } else if (globalUser) organizationId = null;
      if (!organizationId) throw new AppError('Seleccioná la organización responsable para calcular su comisión.', 400, 'ORGANIZATION_REQUIRED');
      context = await resolveOrganizationBillingContext(organizationId);
    }
    res.json({ success: true, data: {
      feePercent: context.feePercent,
      planCode: context.planCode,
      tariffCatalog: CHECKOUT_PRO_TARIFF_CATALOG,
    } });
  } catch (error) {
    next(error);
  }
};

const getActiveSubscription = async (req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();
    const subscription = await subscriptionService.getActiveSubscription(organizationId);
    res.json({ success: true, data: subscription });
  } catch (error) {
    next(error);
  }
};

const changePlan = async (req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();
    const { newPlanId } = req.body;

    if (!newPlanId) {
      throw new AppError('newPlanId es requerido', 400);
    }

    const result = await subscriptionService.changePlan(organizationId, newPlanId);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const cancelSubscription = async (req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();
    const result = await subscriptionService.cancelSubscription(organizationId);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

const getInvoices = async (req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();
    const invoices = await billingService.getInvoices(organizationId);
    res.json({ success: true, data: invoices });
  } catch (error) {
    next(error);
  }
};

const getPayments = async (req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();
    const payments = await billingService.getPayments(organizationId);
    res.json({ success: true, data: payments });
  } catch (error) {
    next(error);
  }
};

const processPayment = async (req, res, next) => {
  try {
    const { invoiceId, provider } = req.body;
    const { organizationId } = tenantStore.getStore();
    
    if (!invoiceId) {
      throw new AppError('invoiceId es requerido', 400);
    }

    const result = await billingService.processPayment({ organizationId, invoiceId, provider });
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getPricingContext,
  getActiveSubscription,
  changePlan,
  cancelSubscription,
  getInvoices,
  getPayments,
  processPayment,
};
