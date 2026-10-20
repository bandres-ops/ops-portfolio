const { AppError } = require('../middleware/errorHandler');
const subscriptionService = require('../services/billing/subscriptionService');
const billingService = require('../services/billing/billingService');
const { tenantStore } = require('../middleware/tenantContext');
const { resolveOrganizationBillingContext } = require('../services/billing/planResolutionService');
const { CHECKOUT_PRO_TARIFF_CATALOG } = require('../config/checkoutProTariffCatalog');

const getPricingContext = async (_req, res, next) => {
  try {
    const { organizationId } = tenantStore.getStore();
    const context = await resolveOrganizationBillingContext(organizationId);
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
