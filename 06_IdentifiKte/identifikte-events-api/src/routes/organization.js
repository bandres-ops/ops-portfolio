const express = require('express');
const router = express.Router();
const { requireAuth, requireRole } = require('../middleware/auth');
const apicache = require('apicache');
const { auditAction } = require('../middleware/audit');
const { getBranding, updateBranding } = require('../controllers/organizationController');
const { getOrganizationDashboard, getOrganizationLogs, exportData } = require('../controllers/metricsController');
const cache = apicache.middleware;
const { getSettings, updateSettings, verifyDomain, getLogs } = require('../controllers/organizationEmailController');

// All organization settings routes require admin or superadmin role
router.use(requireAuth);
router.use(requireRole('admin', 'superadmin', 'owner', 'saas_owner'));

router.get('/branding', getBranding);
router.put('/branding', auditAction({ action: 'update_branding', entity: 'organization' }), updateBranding);

router.get('/email/settings', getSettings);
router.put('/email/settings', auditAction({ action: 'update_email_settings', entity: 'organization' }), updateSettings);
router.post('/email/verify-domain', verifyDomain);
router.get('/email/logs', getLogs);

// Metrics Dashboard & Export
router.get('/metrics/dashboard', cache('15 minutes'), getOrganizationDashboard);
router.get('/metrics/logs', cache('1 minutes'), getOrganizationLogs);
router.get('/metrics/export', exportData);

module.exports = router;
