const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const { auditAction } = require('../middleware/audit');
const {
  getActiveSubscription,
  changePlan,
  cancelSubscription,
  getInvoices,
  getPayments,
  processPayment,
} = require('../controllers/billingController');
const { saasWebhook } = require('../controllers/saasWebhookController');
const { getPlans } = require('../controllers/saasSuperadminController');
const { webhookRateLimiter } = require('../middleware/rateLimiters');

// Webhook for MercadoPago SaaS (Public)
router.post('/mercadopago/webhook', webhookRateLimiter, saasWebhook);

// All billing routes below require admin or superadmin role
router.use(requireAuth);
router.use(requireRole('admin', 'superadmin', 'owner'));

router.get('/plans', getPlans);

router.get('/subscription', getActiveSubscription);
router.post('/subscription/change-plan', auditAction({ action: 'change_plan', entity: 'subscription' }), changePlan);
router.post('/subscription/cancel', auditAction({ action: 'cancel_subscription', entity: 'subscription' }), cancelSubscription);

router.get('/invoices', getInvoices);
router.get('/payments', getPayments);
router.post('/payments/process', auditAction({ action: 'process_payment', entity: 'invoice' }), processPayment);

module.exports = router;
