const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const { auditAction } = require('../middleware/audit');
const { getBranding, updateBranding } = require('../controllers/organizationController');
const { getSettings, updateSettings, verifyDomain, getLogs } = require('../controllers/organizationEmailController');

// All organization settings routes require admin or superadmin role
router.use(requireAuth);
router.use(requireRole('admin', 'superadmin'));

router.get('/branding', getBranding);
router.put('/branding', auditAction({ action: 'update_branding', entity: 'organization' }), updateBranding);

// Email Settings
router.get('/email/settings', getSettings);
router.put('/email/settings', auditAction({ action: 'update_email_settings', entity: 'organization' }), updateSettings);
router.post('/email/verify-domain', verifyDomain);
router.get('/email/logs', getLogs);

module.exports = router;
