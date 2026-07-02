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

// All billing routes require admin or superadmin role
router.use(requireAuth);
router.use(requireRole('admin', 'superadmin'));

router.get('/subscription', getActiveSubscription);
router.post('/subscription/change-plan', auditAction({ action: 'change_plan', entity: 'subscription' }), changePlan);
router.post('/subscription/cancel', auditAction({ action: 'cancel_subscription', entity: 'subscription' }), cancelSubscription);

router.get('/invoices', getInvoices);
router.get('/payments', getPayments);
router.post('/payments/process', auditAction({ action: 'process_payment', entity: 'invoice' }), processPayment);

module.exports = router;
