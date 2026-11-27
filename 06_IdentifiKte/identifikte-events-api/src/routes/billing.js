const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const { tenantMiddleware } = require('../middleware/tenantContext');
const { adminApiRateLimiter } = require('../middleware/rateLimiters');
const { auditAction } = require('../middleware/audit');
const {
  getActiveSubscription,
  changePlan,
  cancelSubscription,
  getInvoices,
  getPayments,
  processPayment,
  getPricingContext,
} = require('../controllers/billingController');
const { saasWebhook } = require('../controllers/saasWebhookController');
const { getPlans } = require('../controllers/saasSuperadminController');
const { webhookRateLimiter } = require('../middleware/rateLimiters');
const { PAYMENTS_ENABLED } = require('../config/env');
const paymentsUnavailable = (_req, res, next) => PAYMENTS_ENABLED ? next()
  : res.status(503).json({ success: false, error: { code: 'PAYMENTS_UNAVAILABLE', message: 'Los pagos no están disponibles en este momento.' } });

// Webhook for MercadoPago SaaS (Public)
router.post('/mercadopago/webhook', webhookRateLimiter, paymentsUnavailable, saasWebhook);

// All billing routes below require admin or superadmin role
router.use(requireAuth, tenantMiddleware, adminApiRateLimiter);
router.get('/pricing-context', requireRole('admin', 'superadmin', 'owner', 'saas_owner'), getPricingContext);
router.use(requireRole('admin', 'superadmin', 'owner'));

router.get('/plans', getPlans);

router.get('/subscription', getActiveSubscription);
router.post('/subscription/change-plan', paymentsUnavailable, auditAction({ action: 'change_plan', entity: 'subscription' }), changePlan);
router.post('/subscription/cancel', paymentsUnavailable, auditAction({ action: 'cancel_subscription', entity: 'subscription' }), cancelSubscription);

router.get('/invoices', getInvoices);
router.get('/payments', getPayments);
router.post('/payments/process', paymentsUnavailable, auditAction({ action: 'process_payment', entity: 'invoice' }), processPayment);

module.exports = router;
